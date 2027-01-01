import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import example from './screenplay.json';
import {formats, storySchema, styleIds, type Story} from '../core/schema';
import {styles} from '../styles';
import {changePrompt, feels, lengths, nextPrompt, partsIn, pastedPrompt, pitchPrompt, shapes, storyPrompt, tellings, wordings, WORDS_PER_SECOND, type Feel, type Length, type Series, type Shape, type Telling, type Wording} from './brief';
import {hot, use, type Comments, type Db, type Sample, type Tts} from './claude';
import {Preview, type PreviewHandle} from './Preview';
import {cueOf, directionsOf, headingOf, isScreenplay, scriptText} from './script';
import {keptOf, narrationOf, planOf, quotesIn, readJson, slug, splitStory, tidy, wordsIn, type Draft, type Look} from './tidy';

type Pitch = {title: string; opening: string; twist: string; last: string};
type From = 'paste' | 'idea';
/** `videos` is how many parts a pasted story is told in, where 0 lets the page decide. `narrator` is '' when Claude chooses. */
type Form = {from: From; telling: Telling; text: string; wording: Wording; videos: number; idea: string; feel: Feel; length: Length; shape: Shape; style: Story['style']; format: Story['format']; narrator: string};
type Saved = {id: string; title: string; story: string; series: string; at: number};
type Kept = {form: Form; draft: Draft | null; pitches: Pitch[]; id: string | null};

const sampleIn = ({style, format}: Look): Draft => ({title: "Four o'clock", story: {...storySchema.parse(example), style, format}, sample: true});
const blank: Form = {from: 'paste', telling: 'screenplay', text: '', wording: 'keep', videos: 0, idea: '', feel: 'creepy', length: 50, shape: 'parts', style: 'toybox', format: 'portrait', narrator: ''};
const MOST_VIDEOS = 6;
/** Words that one video can hold before Claude's answer gets too long. */
const MOST_WORDS = 220;
const froms = {paste: 'Paste my story', idea: 'Start from an idea'} as const;
const frames = {portrait: 'Tall (Shorts)', landscape: 'Wide (YouTube)', square: 'Square'} as const;
const narrators = {'': 'Claude chooses', kid_girl: 'A girl', kid_boy: 'A boy', act_woman: 'A woman', act_man: 'A man'} as const;
const KEY = 'story-writer-1';
/** Both people under the clock tower, which makes a better cover than the first frame. */
const COVER = 1;

const remembered = (data: unknown): Partial<Kept> => {
  if (data && typeof data === 'object' && 'form' in data) return data as Kept;
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>;
  } catch {
    return {};
  }
};
/** A kept story may be from an older version of the studio, so it is checked again. */
const checked = (draft: Draft | null | undefined): Draft | null => {
  const result = storySchema.safeParse(draft?.story);
  return draft && result.success ? {title: String(draft.title), story: result.data, series: draft.series} : null;
};
/** Lengths and shapes on offer can change between versions of this page. */
const usable = (form: Partial<Form> | undefined): Form => {
  const f = {...blank, ...form};
  const known = <K extends keyof Form>(key: K, choices: object) => (String(f[key]) in choices ? f[key] : blank[key]);
  return {...f, from: known('from', froms), telling: known('telling', tellings), wording: known('wording', wordings), feel: known('feel', feels), length: known('length', lengths), shape: known('shape', shapes), style: known('style', styles), format: known('format', formats), narrator: known('narrator', narrators)};
};
const howLong = (words: number) => {
  const seconds = Math.max(5, Math.round(words / WORDS_PER_SECOND / 5) * 5);
  return seconds < 90 ? `${seconds} seconds` : `${(seconds / 60).toFixed(1).replace('.0', '')} minutes`;
};
const nameOf = (draft: Draft) => (draft.series ? `${draft.title}, part ${draft.series.part}` : draft.title);

const problem = (error: unknown) => {
  const code = (error as {code?: string} | null)?.code;
  if (code === 'rate_limited') return 'Claude is busy right now. Wait a minute, then try again.';
  if (code === 'too_long') return 'The story ran too long and was cut off. Choose a shorter length and try again.';
  if (code === 'not_granted') return 'This page needs your permission to ask Claude. Reload it and allow that to write stories.';
  if (code === 'aborted' || (error as Error | null)?.name === 'AbortError') return '';
  return "That story didn't come out right. Try again.";
};

const videosText = (n: number) => (n === 1 ? 'one video' : `${n} videos`);
const requestFor = (title: string) => `Make the video of my saved story "${title}" from the story writer`;

const App: React.FC<{start: Partial<Kept>}> = ({start}) => {
  const [form, setForm] = useState<Form>(() => usable(start.form));
  const [pitches, setPitches] = useState<Pitch[]>(start.pitches ?? []);
  const [history, setHistory] = useState<Draft[]>(() => [checked(start.draft) ?? sampleIn(usable(start.form))]);
  const [id, setId] = useState<string | null>(start.id ?? null);
  const [busy, setBusy] = useState<null | {label: string; lines: string[]}>(null);
  const [note, setNote] = useState('');
  const [change, setChange] = useState('');
  const [scene, setScene] = useState(0);
  const [sample, setSample] = useState<Sample | null | undefined>(undefined);
  const [tts, setTts] = useState<Tts | null>(null);
  const [comments, setComments] = useState<Comments | null>(null);
  const [db, setDb] = useState<Db | null>(null);
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [asked, setAsked] = useState<{title: string; sent: boolean} | null>(null);
  const [sending, setSending] = useState(false);
  /** The form is put away once there is a story to look at. */
  const [another, setAnother] = useState(false);
  const stage = useRef<PreviewHandle>(null);
  const abort = useRef<AbortController | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const handover = useRef<HTMLElement>(null);

  const draft = history[history.length - 1];
  const isSample = Boolean(draft.sample);
  const acted = isScreenplay(draft.story);
  /** Later parts and changes are told the way this story already is. */
  const telling: Telling = acted ? 'screenplay' : 'narrated';
  const starting = isSample || another;
  const put = (next: Draft) => setHistory((h) => [...h.slice(-30), next]);

  useEffect(() => {
    void use<Sample>('sample').then((v) => setSample(() => v));
    void use<Comments>('comments').then((v) => setComments(() => v));
    void use<Tts>('tts').then((v) => setTts(() => v));
    let off: (() => void) | undefined;
    void use<Db>('db').then((v) => {
      setDb(v);
      off = v?.collection('stories').onSnapshot(
        ({docs}) => setSaved(docs.map((d) => {
          const v = d.data() ?? {};
          return {id: d.id, title: String(v.title ?? 'Untitled story'), story: String(v.story ?? ''), series: String(v.series ?? ''), at: Number(v.at) || 0};
        }).sort((a, b) => b.at - a.at)),
        () => setNote("Your saved stories didn't load. Reload the page to try again."),
      );
    });
    return () => off?.();
  }, []);

  const kept = useRef<Kept | null>(null);
  kept.current = {form, pitches, draft: isSample ? null : draft, id};
  useEffect(() => hot?.snapshot?.(() => kept.current), []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(kept.current));
    } catch {
      // Private windows can refuse. The page still works.
    }
  }, [form, pitches, history, id]);

  const ask = async <T,>(label: string, prompt: string, use: (answer: unknown) => T): Promise<T | undefined> => {
    if (!sample || busy) return undefined;
    abort.current = new AbortController();
    stage.current?.stop();
    setNote('');
    setBusy({label, lines: []});
    try {
      const {text, truncated} = await sample(prompt, {
        signal: abort.current.signal,
        modelTier: 'complex',
        cache: false,
        // The narration shows up line by line while the rest of the story is still being written.
        onText: ({text: soFar}) => setBusy({label, lines: [...soFar.matchAll(/"(?:text|directions)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1'))}),
      });
      if (truncated) throw {code: 'too_long'};
      return use(readJson(text));
    } catch (error) {
      setNote(problem(error));
      return undefined;
    } finally {
      setBusy(null);
    }
  };

  const suggest = async () => {
    const next = await ask('Thinking of three stories', pitchPrompt(form, pitches.map((p) => p.title)), (v) =>
      (v as Pitch[]).filter((p) => p && p.title && p.opening && p.twist).slice(0, 3).map((p) => ({title: String(p.title), opening: String(p.opening), twist: String(p.twist), last: String(p.last ?? '')})),
    );
    if (next?.length) setPitches(next);
  };
  const look: Look = {style: draft.story.style, format: draft.story.format, ...(form.narrator ? {narrator: form.narrator} : {})};
  const show = (next: Draft) => {
    put(next);
    setId(null);
    setAsked(null);
    setAnother(false);
    top.current?.scrollIntoView({behavior: 'smooth'});
  };
  const pastedWords = wordsIn(form.text);
  const bestFit = Math.min(form.wording === 'keep' ? MOST_VIDEOS : 3, Math.max(1, Math.round(pastedWords / 130)));
  const videos = form.videos || bestFit;
  /** Films one part of a pasted story. */
  const film = async (telling: Telling, script: string[], part: number, {wording, length}: {wording: Wording; length: Length}, before?: Draft) => {
    const last = before && {title: before.title, narrator: before.story.narrator, cast: before.story.cast, scenes: before.story.scenes};
    const next = await ask(script.length > 1 ? `Filming part ${part} of ${script.length}` : 'Filming your story', pastedPrompt({telling, script, part, wording, feel: form.feel, length}, last), (v): Draft => {
      const made = tidy(v, form.feel, before ? {...look, narrator: before.story.narrator} : look, telling);
      if (script.length === 1) return made;
      const name = before?.title ?? made.title;
      return {...made, title: name, series: {shape: 'parts', part, name, before: [], plan: '', script, wording, length}};
    });
    if (!next) return;
    show(next);
    // Only English can be compared, because anything else was translated.
    if (wording === 'keep' && !/[^\u0000-\u024f\u2000-\u206f]/.test(script[part - 1]) && keptOf(telling === 'screenplay' ? quotesIn(script[part - 1]) : script[part - 1], narrationOf(next.story)) < 0.85) setNote('Claude changed some of your words. Check the lines below, and tap any line to put it right.');
  };
  const write = async (pitch?: Pitch) => {
    const next = await ask(pitch ? `Writing "${pitch.title}"` : 'Writing your story', storyPrompt(form, pitch), (v): Draft => {
      const made = tidy(v, form.feel, look, form.telling);
      return form.shape === 'whole' ? made : {...made, series: {shape: form.shape, part: 1, name: made.title, before: [], plan: planOf(v)}};
    });
    if (next) show(next);
  };
  const more = draft.series && !(draft.series.shape === 'parts' && draft.series.part >= partsIn(draft.series)) ? draft.series : null;
  const writeNext = async () => {
    if (!more) return;
    if (more.script) return film(telling, more.script, more.part + 1, {wording: more.wording ?? 'keep', length: more.length ?? 50}, draft);
    const {cast, scenes, narrator, music} = draft.story;
    const words = narrationOf(draft.story);
    const next = await ask(`Writing part ${more.part + 1}`, nextPrompt(telling, {title: draft.title, narrator, music, cast, scenes}, {...more, name: draft.title}, words), (v): Draft => {
      const series: Series = {...more, part: more.part + 1, name: draft.title, before: [...more.before, words], plan: planOf(v) || more.plan};
      return {...tidy(v, form.feel, {...look, narrator}, telling), title: draft.title, series};
    });
    if (next) show(next);
  };
  const rewrite = async () => {
    const {cast, scenes, narrator, music} = draft.story;
    const next = await ask('Making that change', changePrompt(telling, {title: draft.title, narrator, music, cast, scenes}, change), (v): Draft => ({...tidy(v, form.feel, {style: look.style, format: look.format}, telling), series: draft.series}));
    if (!next) return;
    put(next);
    setChange('');
  };

  const editLine = (s: number, l: number, text: string) => {
    if (text === draft.story.scenes[s].says[l].text) return;
    const scenes = draft.story.scenes.map((sc, i) => (i === s ? {...sc, says: text ? sc.says.map((line, k) => (k === l ? {...line, text} : line)) : sc.says.filter((_, k) => k !== l)} : sc));
    put({...draft, sample: false, story: {...draft.story, scenes}});
  };
  const removeScene = (s: number) => {
    const {scenes} = draft.story;
    if (scenes.length < 2) return;
    // The heading stays with the rest of its scene.
    const next = scenes[s + 1];
    const keep = acted && next && !next.heading && !next.black ? scenes[s].heading : undefined;
    put({...draft, sample: false, story: {...draft.story, scenes: scenes.flatMap((sc, i) => (i === s ? [] : i === s + 1 && keep ? [{...sc, heading: keep}] : [sc]))}});
  };
  const restyle = (next: Partial<Look>) => {
    setForm({...form, ...next});
    put({...draft, story: {...draft.story, ...next}});
  };

  const save = async (): Promise<string | undefined> => {
    if (!db) return undefined;
    const key = id ?? `${slug(nameOf(draft))}-${Math.floor(Date.now() / 1000).toString(36)}`;
    try {
      await db.doc(`stories/${key}`).set({title: nameOf(draft), story: JSON.stringify(draft.story), series: draft.series ? JSON.stringify({...draft.series, name: draft.title}) : '', at: Date.now()});
      setId(key);
      setNote('');
      return key;
    } catch {
      setNote("The story didn't save. Try again.");
      return undefined;
    }
  };
  /** Saves the story and asks Claude for the video. Where the page can't reach Claude, it shows a message to send instead. */
  const order = async () => {
    setSending(true);
    setAsked(null);
    const title = nameOf(draft);
    const key = await save();
    let sent = false;
    try {
      if (key && comments && handover.current && (await comments.canSendToClaude()) === 'available') {
        await comments.sendToClaude({anchor: await comments.anchorFor(handover.current), text: `${requestFor(title)}. It is saved as stories/${key}, in the ${styles[draft.story.style].name} look, ${draft.story.format}.`});
        sent = true;
      }
    } catch {
      // The message to copy takes over.
    }
    if (key) setAsked({title, sent});
    setSending(false);
  };
  const open = (s: Saved) => {
    try {
      const story = checked({title: s.title, story: JSON.parse(s.story) as Story});
      const series = s.series ? (JSON.parse(s.series) as Series) : undefined;
      if (!story) throw new Error('old');
      put(series ? {...story, title: series.name, series} : story);
      setId(s.id);
      setAsked(null);
      setAnother(false);
      setForm({...form, style: story.story.style, format: story.story.format});
      top.current?.scrollIntoView({behavior: 'smooth'});
    } catch {
      setNote(`"${s.title}" can't be opened. It may be damaged.`);
    }
  };

  const spoken = draft.story.scenes.flatMap((s) => s.says).reduce((n, l) => n + l.text.split(/\s+/).length, 0);
  const cannot = sample === null;
  const foreign = form.from === 'paste' && /[\u0370-\u1fff\u3040-\ud7ff]/.test(form.text);
  const crowded = form.wording === 'keep' && pastedWords / videos > MOST_WORDS;
  let shown = 0;

  return (
    <div className={isSample ? 'page trying' : 'page'} ref={top}>
      <section className="stage" aria-label="Preview">
        <div className={`screen ${draft.story.format}`}><Preview key={history.length} ref={stage} story={draft.story} tts={tts} still={isSample ? COVER : 0} onScene={setScene} /></div>
      </section>

      <main>
        <header>
          <h1>Story writer</h1>
          <p>Paste a story and pick a look. Claude turns it into a screenplay and films it shot by shot, and you can watch it here before it becomes a video.</p>
        </header>

        {starting ? (
          <section className="ask first">
            <div className="tabs" role="group" aria-label="Where the story comes from">
              {Object.entries(froms).map(([k, name]) => <button key={k} aria-pressed={form.from === k} onClick={() => setForm({...form, from: k as From})}>{name}</button>)}
            </div>
            {form.from === 'paste' ? (
              <>
                <label htmlFor="story">Your story</label>
                <textarea id="story" rows={8} value={form.text} onChange={(e) => setForm({...form, text: e.target.value})} placeholder="Paste the whole story here. If it has a title, put it on the first line." />
                <p className="facts">{!pastedWords ? 'About 90 words make a 50 second video.' : form.wording === 'keep' ? `${pastedWords} words, about ${howLong(pastedWords)}${videos > 1 ? ` in ${videos} videos` : ''}.` : `${pastedWords} words, shortened to ${videos > 1 ? `${videos} videos of ` : ''}about ${form.length} seconds.`}{foreign ? ' The voices speak English, so Claude will translate it.' : ''}</p>
                {crowded ? <p className="note">That's a lot for {videos > 1 ? `${videos} videos` : 'one video'}. {videos < MOST_VIDEOS ? 'Choose more videos, or "Shorten it to fit".' : 'Choose "Shorten it to fit", or paste it in two halves.'}</p> : null}
              </>
            ) : (
              <>
                <label htmlFor="idea">Your idea</label>
                <textarea id="idea" rows={3} value={form.idea} onChange={(e) => setForm({...form, idea: e.target.value})} placeholder="A school where nobody has a shadow. Or leave this empty for a surprise." />
              </>
            )}
            <div className="picks">
              {form.from === 'paste' ? (
                <>
                  <label>Words
                    <select id="wording" value={form.wording} onChange={(e) => setForm({...form, wording: e.target.value as Wording})}>
                      {Object.entries(wordings).map(([k, w]) => <option key={k} value={k}>{w.name}</option>)}
                    </select>
                  </label>
                  <label>Told in
                    <select id="videos" value={form.videos} onChange={(e) => setForm({...form, videos: Number(e.target.value)})}>
                      <option value={0}>{pastedWords ? `Best fit (${videosText(bestFit)})` : 'Best fit'}</option>
                      {Array.from({length: MOST_VIDEOS}, (_, i) => <option key={i} value={i + 1}>{videosText(i + 1)}</option>)}
                    </select>
                  </label>
                </>
              ) : (
                <label>Told as
                  <select id="shape" value={form.shape} onChange={(e) => setForm({...form, shape: e.target.value as Shape})}>
                    {Object.entries(shapes).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
                  </select>
                </label>
              )}
              <label>Script
                <select id="telling" value={form.telling} onChange={(e) => setForm({...form, telling: e.target.value as Telling})}>
                  {Object.entries(tellings).map(([k, t]) => <option key={k} value={k}>{t.name}</option>)}
                </select>
              </label>
              {form.from === 'idea' || form.wording === 'tighten' ? (
                <label>{(form.from === 'paste' ? videos === 1 : form.shape === 'whole') ? 'Length' : 'Length of each part'}
                  <select id="length" value={form.length} onChange={(e) => setForm({...form, length: Number(e.target.value) as Length})}>
                    {Object.keys(lengths).map((k) => <option key={k} value={k}>{k} seconds</option>)}
                  </select>
                </label>
              ) : null}
              <label>Mood and music
                <select id="feel" value={form.feel} onChange={(e) => setForm({...form, feel: e.target.value as Feel})}>
                  {Object.entries(feels).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}
                </select>
              </label>
            </div>
            <p className="facts">{tellings[form.telling].does}{form.telling === 'screenplay' && form.from === 'paste' && form.wording === 'keep' ? ' Lines in quotes stay word for word, and the rest becomes what we see.' : ''}</p>
          </section>
        ) : (
          <div className="row again"><button onClick={() => setAnother(true)}>Start another story</button></div>
        )}

        <section className="look">
          <h2 id="looks">Look</h2>
          <div className="looks" role="group" aria-labelledby="looks">
            {[...styleIds].reverse().map((s) => (
              <button key={s} aria-pressed={draft.story.style === s} onClick={() => draft.story.style !== s && restyle({style: s})}>
                <img src={`looks/${s}.jpg`} alt="" width={360} height={360} />{styles[s].name}
              </button>
            ))}
          </div>
          <div className="picks">
            <label>Shape
              <select id="format" value={draft.story.format} onChange={(e) => restyle({format: e.target.value as Story['format']})}>
                {Object.entries(frames).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
              </select>
            </label>
            {starting ? (
              <label>{form.telling === 'screenplay' ? 'Voice-over' : 'Narrator'}
                <select id="narrator" value={form.narrator} onChange={(e) => setForm({...form, narrator: e.target.value})}>
                  {Object.entries(narrators).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {starting ? (
            <div className="row">
              {form.from === 'paste' ? (
                <button className="main" disabled={!sample || !!busy || !pastedWords} onClick={() => void film(form.telling, splitStory(form.text, videos), 1, form)}>Film my story</button>
              ) : (
                <>
                  <button className="main" disabled={!sample || !!busy} onClick={() => void write()}>Write the story</button>
                  <button disabled={!sample || !!busy} onClick={() => void suggest()}>{pitches.length ? 'Three more ideas' : 'Give me three ideas'}</button>
                </>
              )}
              {another && !isSample ? <button onClick={() => setAnother(false)}>Cancel</button> : null}
            </div>
          ) : null}
          {cannot ? <p className="note">Claude isn't available in this view, so new stories can't be made here. You can still edit and play this one.</p> : null}
          {note ? <p className="note" role="alert">{note}</p> : null}
          {busy ? (
            <div className="busy" role="status">
              <p><b>{busy.label}...</b> {busy.lines.length ? `${busy.lines.length} lines so far` : 'This can take a minute or two.'}</p>
              {busy.lines.slice(-3).map((l, i) => <q key={busy.lines.length - 3 + i}>{l}</q>)}
              <button onClick={() => abort.current?.abort()}>Stop</button>
            </div>
          ) : null}
        </section>

        {starting && form.from === 'idea' && pitches.length ? (
          <section>
            <h2>Pick one to write</h2>
            <ul className="pitches">
              {pitches.map((p) => (
                <li key={p.title}>
                  <h3>{p.title}</h3>
                  <q>{p.opening}</q>
                  <details><summary>Show the twist</summary><p>{p.twist}</p></details>
                  <button disabled={!sample || !!busy} onClick={() => void write(p)}>Write this one</button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="script">
          <div className="head">
            <input id="title" aria-label="Title" value={draft.title} onChange={(e) => setHistory((h) => [...h.slice(0, -1), {...draft, title: e.target.value}])} />
            <button disabled={history.length < 2} onClick={() => setHistory((h) => h.slice(0, -1))}>Undo</button>
          </div>
          <p className="facts">{isSample ? 'A sample story. ' : draft.series ? `Part ${draft.series.part}${draft.series.shape === 'parts' ? ` of ${partsIn(draft.series)}` : ''}. ` : ''}{draft.story.scenes.length} shots, {spoken} words. {acted ? 'Tap a number to play from there, or a spoken line to change it. To change what happens, ask below.' : 'Tap a number to play from there, or a line to change it.'}</p>
          <ol className={acted ? 'acted' : undefined}>
            {draft.story.scenes.map((s, i) => (
              <li key={`${history.length}-${i}`} className={i === scene ? 'now' : ''}>
                {acted && headingOf(draft.story, i) ? <h3>{headingOf(draft.story, i)}</h3> : null}
                <button className="play" aria-label={`Play from shot ${i + 1}`} onClick={() => stage.current?.playScene(i)}>{++shown}</button>
                {acted ? (
                  <div>
                    {directionsOf(s) ? <p>{directionsOf(s)}</p> : null}
                    {s.says.map((l, k) => {
                      const {name, manner} = cueOf(draft.story, s, l);
                      const before = k > 0 && cueOf(draft.story, s, s.says[k - 1]);
                      const goesOn = before && before.name === name && before.manner === manner;
                      return <div key={k} className="speech">{goesOn ? null : <><b>{name}</b>{manner ? <i>({manner})</i> : null}</>}<Line text={l.text} label={`${name}, shot ${i + 1}`} onDone={(t) => editLine(i, k, t)} /></div>;
                    })}
                  </div>
                ) : (
                  <div>
                    {s.says.length ? s.says.map((l, k) => <Line key={k} text={l.text} label={`Shot ${i + 1}`} onDone={(t) => editLine(i, k, t)} />) : <i>No words</i>}
                  </div>
                )}
                <button className="cut" aria-label={`Remove shot ${i + 1}`} onClick={() => removeScene(i)}>×</button>
              </li>
            ))}
          </ol>
        </section>

        {more ? (
          <section>
            <h2>Carry on with part {more.part + 1}{more.script ? ` of ${more.script.length}` : ''}</h2>
            <p>{id ? 'Claude remembers everything that happened so far.' : 'Save this part below first if you want to keep it. Claude remembers everything that happened so far.'}</p>
            <div className="row"><button className="main" disabled={!sample || !!busy} onClick={() => void writeNext()}>{more.script ? 'Film' : 'Write'} part {more.part + 1}</button></div>
          </section>
        ) : null}

        <section className="ask">
          <label htmlFor="change">Ask for a change</label>
          <textarea id="change" rows={2} value={change} onChange={(e) => setChange(e.target.value)} placeholder="Make the ending scarier. Set it at night. Give the baker a bigger part." />
          <div className="row"><button disabled={!sample || !!busy || !change.trim()} onClick={() => void rewrite()}>Change the story</button></div>
        </section>

        <section className="save" ref={handover}>
          <h2>Turn it into a video</h2>
          <p>{isSample ? 'This is the sample story. Once yours is here, this button sends it to Claude to make the finished video.' : 'Claude records the voices and makes the finished video. That takes a while, and it arrives in your project.'}</p>
          <div className="row">
            <button className="main" disabled={!db || isSample || sending || !!busy} onClick={() => void order()}>{sending ? 'Sending...' : 'Make my video'}</button>
            <button disabled={!db || isSample} onClick={() => void save()}>{id ? 'Save changes' : 'Save for later'}</button>
            {acted ? <Copy text={scriptText(nameOf(draft), draft.story)}>Copy the script</Copy> : null}
            <Copy text={JSON.stringify({title: draft.title, ...draft.story}, null, 1)}>Copy the story file</Copy>
          </div>
          {asked ? (
            <div className="next" role="status">
              {asked.sent ? <p>Sent to Claude. The video will arrive in your project, and Claude replies in this page's comments.</p> : <><p>Your story is saved. One more step: send this message in your project.</p><q>{requestFor(asked.title)}</q><Copy text={requestFor(asked.title)}>Copy message</Copy></>}
            </div>
          ) : null}
          {saved?.length ? (
            <>
              <h3>Your stories</h3>
              <ul className="saved">
                {saved.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => open(s)}>{s.title}</button>
                    <Remove onYes={() => void db?.doc(`stories/${s.id}`).delete().catch(() => setNote("That story didn't delete. Try again."))} title={s.title} />
                  </li>
                ))}
              </ul>
            </>
          ) : db && saved ? <p className="facts">Stories you save are listed here.</p> : null}
        </section>
      </main>
    </div>
  );
};

/** A spoken line that grows with its words and saves when you leave it. */
const Line: React.FC<{text: string; label: string; onDone: (text: string) => void}> = ({text, label, onDone}) => {
  const [value, setValue] = useState(text);
  return (
    <div className="line" data-text={`${value} `}>
      <textarea aria-label={label} rows={1} value={value} onChange={(e) => setValue(e.target.value.replace(/\n/g, ' '))} onBlur={() => onDone(value.trim())} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </div>
  );
};

const Copy: React.FC<{text: string; children: string}> = ({text, children}) => {
  const [label, setLabel] = useState(children);
  return (
    <button onClick={() => {
      void navigator.clipboard.writeText(text).then(() => setLabel('Copied'), () => setLabel("Couldn't copy")).then(() => setTimeout(() => setLabel(children), 1800));
    }}>{label}</button>
  );
};

const Remove: React.FC<{title: string; onYes: () => void}> = ({title, onYes}) => {
  const [sure, setSure] = useState(false);
  return <button className="cut" aria-label={`Delete ${title}`} onBlur={() => setSure(false)} onClick={() => (sure ? onYes() : setSure(true))}>{sure ? 'Delete?' : '×'}</button>;
};

const begin = (data: unknown) => {
  const root = document.getElementById('app');
  if (root) createRoot(root).render(<App start={remembered(data)} />);
};
if (hot?.ready) hot.ready(begin);
else begin(hot?.data);
