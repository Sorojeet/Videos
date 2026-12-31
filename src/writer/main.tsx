import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import example from '../../stories/it-snows-every-day.json';
import {storySchema, styleIds, type Story} from '../core/schema';
import {styles} from '../styles';
import {changePrompt, feels, LAST_PART, lengths, nextPrompt, pitchPrompt, shapes, storyPrompt, type Feel, type Length, type Series, type Shape} from './brief';
import {hot, use, type Db, type Sample, type Tts} from './claude';
import {Preview, type PreviewHandle} from './Preview';
import {narrationOf, planOf, readJson, slug, tidy, type Draft} from './tidy';

type Pitch = {title: string; opening: string; twist: string; last: string};
type Form = {idea: string; feel: Feel; length: Length; shape: Shape; style: Story['style']};
type Saved = {id: string; title: string; story: string; series: string; at: number};
type Kept = {form: Form; draft: Draft | null; pitches: Pitch[]; id: string | null};

const sampleDraft: Draft = {title: 'It snows every day', story: storySchema.parse(example)};
const blank: Form = {idea: '', feel: 'creepy', length: 50, shape: 'parts', style: 'blocky'};
const KEY = 'story-writer-1';
/** The shot with the giant in the sky, which makes a better cover than the first frame. */
const COVER = 17;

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
  return {...f, length: f.length in lengths ? f.length : blank.length, shape: f.shape in shapes ? f.shape : blank.shape};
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

const App: React.FC<{start: Partial<Kept>}> = ({start}) => {
  const [form, setForm] = useState<Form>(usable(start.form));
  const [pitches, setPitches] = useState<Pitch[]>(start.pitches ?? []);
  const [history, setHistory] = useState<Draft[]>(() => [checked(start.draft) ?? sampleDraft]);
  const [id, setId] = useState<string | null>(start.id ?? null);
  const [busy, setBusy] = useState<null | {label: string; lines: string[]}>(null);
  const [note, setNote] = useState('');
  const [change, setChange] = useState('');
  const [scene, setScene] = useState(0);
  const [sample, setSample] = useState<Sample | null | undefined>(undefined);
  const [tts, setTts] = useState<Tts | null>(null);
  const [db, setDb] = useState<Db | null>(null);
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const stage = useRef<PreviewHandle>(null);
  const abort = useRef<AbortController | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const draft = history[history.length - 1];
  const isSample = draft === sampleDraft;
  const put = (next: Draft) => setHistory((h) => [...h.slice(-30), next]);

  useEffect(() => {
    void use<Sample>('sample').then((v) => setSample(() => v));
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
        onText: ({text: soFar}) => setBusy({label, lines: [...soFar.matchAll(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1'))}),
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
  const write = async (pitch?: Pitch) => {
    const next = await ask(pitch ? `Writing "${pitch.title}"` : 'Writing your story', storyPrompt(form, pitch), (v): Draft => {
      const made = tidy(v, form.feel, form.style);
      return form.shape === 'whole' ? made : {...made, series: {shape: form.shape, part: 1, name: made.title, before: [], plan: planOf(v)}};
    });
    if (!next) return;
    put(next);
    setId(null);
    setAsked(null);
    top.current?.scrollIntoView({behavior: 'smooth'});
  };
  const more = draft.series && !(draft.series.shape === 'parts' && draft.series.part >= LAST_PART) ? draft.series : null;
  const writeNext = async () => {
    if (!more) return;
    const {cast, scenes, narrator, music, style} = draft.story;
    const words = narrationOf(draft.story);
    const next = await ask(`Writing part ${more.part + 1}`, nextPrompt({title: draft.title, narrator, music, cast, scenes}, {...more, name: draft.title}, words), (v): Draft => {
      const series: Series = {...more, part: more.part + 1, name: draft.title, before: [...more.before, words], plan: planOf(v) || more.plan};
      return {...tidy(v, form.feel, style), title: draft.title, series};
    });
    if (!next) return;
    put(next);
    setId(null);
    setAsked(null);
    top.current?.scrollIntoView({behavior: 'smooth'});
  };
  const rewrite = async () => {
    const {cast, scenes, narrator, music} = draft.story;
    const next = await ask('Making that change', changePrompt({title: draft.title, narrator, music, cast, scenes}, change), (v): Draft => ({...tidy(v, form.feel, draft.story.style), series: draft.series}));
    if (!next) return;
    put(next);
    setChange('');
  };

  const editLine = (s: number, l: number, text: string) => {
    if (text === draft.story.scenes[s].says[l].text) return;
    const scenes = draft.story.scenes.map((sc, i) => (i === s ? {...sc, says: text ? sc.says.map((line, k) => (k === l ? {...line, text} : line)) : sc.says.filter((_, k) => k !== l)} : sc));
    put({...draft, story: {...draft.story, scenes}});
  };
  const removeScene = (s: number) => {
    if (draft.story.scenes.length > 1) put({...draft, story: {...draft.story, scenes: draft.story.scenes.filter((_, i) => i !== s)}});
  };
  const restyle = (style: Story['style']) => {
    setForm({...form, style});
    put({...draft, story: {...draft.story, style}});
  };

  const save = async () => {
    if (!db) return;
    const key = id ?? `${slug(nameOf(draft))}-${Math.floor(Date.now() / 1000).toString(36)}`;
    try {
      await db.doc(`stories/${key}`).set({title: nameOf(draft), story: JSON.stringify(draft.story), series: draft.series ? JSON.stringify({...draft.series, name: draft.title}) : '', at: Date.now()});
      setId(key);
      setAsked(nameOf(draft));
      setNote('');
    } catch {
      setNote("The story didn't save. Try again.");
    }
  };
  const open = (s: Saved) => {
    try {
      const story = checked({title: s.title, story: JSON.parse(s.story) as Story});
      const series = s.series ? (JSON.parse(s.series) as Series) : undefined;
      if (!story) throw new Error('old');
      put(series ? {...story, title: series.name, series} : story);
      setId(s.id);
      setAsked(null);
      setForm({...form, style: story.story.style});
      top.current?.scrollIntoView({behavior: 'smooth'});
    } catch {
      setNote(`"${s.title}" can't be opened. It may be damaged.`);
    }
  };

  const request = `Make the video of my saved story "${asked ?? nameOf(draft)}" from the story writer`;
  const words = draft.story.scenes.flatMap((s) => s.says).reduce((n, l) => n + l.text.split(/\s+/).length, 0);
  const cannot = sample === null;
  let shown = 0;

  return (
    <div className="page" ref={top}>
      <section className="stage" aria-label="Preview">
        <div className="screen"><Preview key={history.length} ref={stage} story={draft.story} tts={tts} still={isSample ? COVER : 0} onScene={setScene} /></div>
      </section>

      <main>
        <header>
          <h1>Story writer</h1>
          <p>Say what the story is about. Claude writes it, casts it and films it, shot by shot.</p>
        </header>

        <section className="ask">
          <label htmlFor="idea">Your idea</label>
          <textarea id="idea" rows={3} value={form.idea} onChange={(e) => setForm({...form, idea: e.target.value})} placeholder="A school where nobody has a shadow. Or leave this empty for a surprise." />
          <div className="picks">
            <label>Mood
              <select id="feel" value={form.feel} onChange={(e) => setForm({...form, feel: e.target.value as Feel})}>
                {Object.entries(feels).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}
              </select>
            </label>
            <label>{form.shape === 'whole' ? 'Length' : 'Length of each part'}
              <select id="length" value={form.length} onChange={(e) => setForm({...form, length: Number(e.target.value) as Length})}>
                {Object.keys(lengths).map((k) => <option key={k} value={k}>{k} seconds</option>)}
              </select>
            </label>
            <label>Told as
              <select id="shape" value={form.shape} onChange={(e) => setForm({...form, shape: e.target.value as Shape})}>
                {Object.entries(shapes).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
              </select>
            </label>
            <label>Look
              <select id="style" value={draft.story.style} onChange={(e) => restyle(e.target.value as Story['style'])}>
                {[...styleIds].reverse().map((s) => <option key={s} value={s}>{styles[s].name}</option>)}
              </select>
            </label>
          </div>
          <div className="row">
            <button className="main" disabled={!sample || !!busy} onClick={() => void write()}>Write the story</button>
            <button disabled={!sample || !!busy} onClick={() => void suggest()}>{pitches.length ? 'Three more ideas' : 'Give me three ideas'}</button>
          </div>
          {cannot ? <p className="note">Claude isn't available in this view, so new stories can't be written here. You can still edit and play this one.</p> : null}
          {note ? <p className="note" role="alert">{note}</p> : null}
          {busy ? (
            <div className="busy" role="status">
              <p><b>{busy.label}...</b> {busy.lines.length ? `${busy.lines.length} lines so far` : 'This can take a minute or two.'}</p>
              {busy.lines.slice(-3).map((l, i) => <q key={busy.lines.length - 3 + i}>{l}</q>)}
              <button onClick={() => abort.current?.abort()}>Stop</button>
            </div>
          ) : null}
        </section>

        {pitches.length ? (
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
          <p className="facts">{isSample ? 'A sample story. ' : draft.series ? `Part ${draft.series.part}${draft.series.shape === 'parts' ? ` of ${LAST_PART}` : ''}. ` : ''}{draft.story.scenes.length} shots, {words} words. Tap a number to play from there, or a line to change it.</p>
          <ol>
            {draft.story.scenes.map((s, i) => (
              <li key={`${history.length}-${i}`} className={i === scene ? 'now' : ''}>
                <button className="play" aria-label={`Play from shot ${i + 1}`} onClick={() => stage.current?.playScene(i)}>{++shown}</button>
                <div>
                  {s.says.length ? s.says.map((l, k) => <Line key={k} text={l.text} label={`Shot ${i + 1}`} onDone={(t) => editLine(i, k, t)} />) : <i>No words</i>}
                </div>
                <button className="cut" aria-label={`Remove shot ${i + 1}`} onClick={() => removeScene(i)}>×</button>
              </li>
            ))}
          </ol>
        </section>

        {more ? (
          <section>
            <h2>Carry on with part {more.part + 1}</h2>
            <p>{id ? 'Claude remembers everything that happened so far.' : 'Save this part below first if you want to keep it. Claude remembers everything that happened so far.'}</p>
            <div className="row"><button className="main" disabled={!sample || !!busy} onClick={() => void writeNext()}>Write part {more.part + 1}</button></div>
          </section>
        ) : null}

        <section className="ask">
          <label htmlFor="change">Ask for a change</label>
          <textarea id="change" rows={2} value={change} onChange={(e) => setChange(e.target.value)} placeholder="Make the ending scarier. Set it at night. Give the baker a bigger part." />
          <div className="row"><button disabled={!sample || !!busy || !change.trim()} onClick={() => void rewrite()}>Change the story</button></div>
        </section>

        <section className="save">
          <h2>Turn it into a video</h2>
          <p>Save the story here, then ask Claude for the video in your Videos project. The finished video has a recorded narrator.</p>
          <div className="row">
            <button className="main" disabled={!db} onClick={() => void save()}>{id ? 'Save changes' : 'Save this story'}</button>
            <Copy text={JSON.stringify({title: draft.title, ...draft.story}, null, 1)}>Copy the story file</Copy>
          </div>
          {asked ? <div className="next"><p>Saved. Now send this in your Videos project:</p><q>{request}</q><Copy text={request}>Copy message</Copy></div> : null}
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

/** A line of narration that grows with its words and saves when you leave it. */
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
