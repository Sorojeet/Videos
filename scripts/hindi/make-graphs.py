"""Draws the two small ONNX graphs in scripts/hindi from AI4Bharat's Hindi model. Only needed if that model changes.

pip install coqui-tts==0.29.0 torch torchaudio torchcodec onnx
python scripts/hindi/make-graphs.py <unzipped hi folder> scripts/hindi

The graphs hold no weights. weights.json says where each weight is in the original files, so scripts/hindi.mjs can copy it from there.
"""
import io, json, pickle, sys, zipfile
import numpy as np, onnx, torch
from onnx import numpy_helper

src, out = sys.argv[1:3]
config = json.load(open(f'{src}/fastpitch/config.json'))
config['speakers_file'] = config['model_args']['speakers_file'] = f'{src}/fastpitch/speakers.pth'
json.dump(config, open('/tmp/hindi-config.json', 'w'))
from TTS.utils.synthesizer import Synthesizer
tts = Synthesizer(tts_checkpoint=f'{src}/fastpitch/best_model.pth', tts_config_path='/tmp/hindi-config.json', vocoder_checkpoint=f'{src}/hifigan/best_model.pth', vocoder_config=f'{src}/hifigan/config.json', use_cuda=False)
model, vocoder = tts.tts_model.eval(), tts.vocoder_model.model_g.eval()


class Attention(torch.nn.Module):
    """The same sum as PyTorch's own, which writes the length of the example sentence into the graph."""

    def __init__(self, its):
        super().__init__()
        self.its = its

    def forward(self, x, *_, **__):
        q, k, v = torch.nn.functional.linear(x.transpose(0, 1), self.its.in_proj_weight, self.its.in_proj_bias).chunk(3, dim=-1)
        seen = torch.softmax(q @ k.transpose(1, 2) / self.its.embed_dim ** 0.5, dim=-1)
        return self.its.out_proj(seen @ v).transpose(0, 1), seen


for module in [*model.modules()]:
    if isinstance(getattr(module, 'self_attn', None), torch.nn.MultiheadAttention):
        module.self_attn = Attention(module.self_attn)


class Part(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.model, self.vocoder = model, vocoder


class Read(Part):
    """Letters in. Out: what the model makes of them, how long to hold each (log frames) and how high to say it."""

    def forward(self, letters, speaker):
        g = model.emb_g(speaker).unsqueeze(-1)
        mask = torch.ones_like(letters, dtype=torch.float32).unsqueeze(1)
        hidden, mask, _, _ = model._forward_encoder(letters, mask, g)
        return hidden, model.duration_predictor(hidden, mask), model.pitch_predictor(hidden, mask)


class Speak(Part):
    """letter_at says which letter each frame belongs to. Gives the sound, 256 samples a frame, with 5 frames added at each end."""

    def forward(self, hidden, pitch, letter_at):
        frames = torch.index_select(hidden + model.pitch_emb(pitch), 2, letter_at)
        mask = torch.ones_like(frames[:, :1])
        mel = model.decoder(model.pos_encoder(frames, mask), mask, g=None)
        return vocoder.inference(mel)


letters = torch.tensor([tts.tts_model.tokenizer.text_to_ids('बहुत समय पहले, पहाड़ों के बीच.')])
speaker = torch.tensor([1])
with torch.no_grad():
    hidden, hold, pitch = Read()(letters, speaker)
    frames = torch.clamp(torch.round(torch.exp(hold) - 1), min=1).long().flatten()
    at = torch.repeat_interleave(torch.arange(len(frames)), frames)
    common = dict(opset_version=17, dynamo=False, do_constant_folding=False)
    torch.onnx.export(Read(), (letters, speaker), f'{out}/read.onnx', input_names=['letters', 'speaker'], output_names=['hidden', 'hold', 'pitch'], dynamic_axes={'letters': {1: 'n'}, 'hidden': {2: 'n'}, 'hold': {2: 'n'}, 'pitch': {2: 'n'}}, **common)
    torch.onnx.export(Speak(), (hidden, pitch, at), f'{out}/speak.onnx', input_names=['hidden', 'pitch', 'letter_at'], output_names=['sound'], dynamic_axes={'hidden': {2: 'n'}, 'pitch': {2: 'n'}, 'letter_at': {0: 'f'}, 'sound': {2: 's'}}, **common)
    np.savez('/tmp/hindi-check.npz', letters=letters, at=at, sound=Speak()(hidden, pitch, at), hold=hold)


def places(file):
    """Where each weight's numbers are: the entry in the .pth file (a zip), the byte they start at, and whether they lie on their side."""
    z = zipfile.ZipFile(file)
    top = z.namelist()[0].split('/')[0]
    found = {}

    class Unpickler(pickle.Unpickler):
        def find_class(self, module, name):
            if name == '_rebuild_tensor_v2':
                return lambda storage, offset, size, stride, *_: (storage, offset, len(stride) > 1 and stride[-1] != 1 and size[-1] != 1)
            if name == '_rebuild_parameter':
                return lambda data, *_: data
            if module == 'collections':
                return super().find_class(module, name)
            return lambda *a, **k: None

        def persistent_load(self, pid):
            return pid[2]

    for name, v in Unpickler(io.BytesIO(z.read(f'{top}/data.pkl'))).load()['model'].items():
        found[name] = (f'{top}/data/{v[0]}', v[1] * 4, v[2])
    return found


weights = {}
state = {('fastpitch', k): v for k, v in torch.load(f'{src}/fastpitch/best_model.pth', map_location='cpu')['model'].items()}
state |= {('hifigan', k): v for k, v in torch.load(f'{src}/hifigan/best_model.pth', map_location='cpu')['model'].items() if k.startswith('model_g.')}
where = {part: places(f'{src}/{part}/best_model.pth') for part in ('fastpitch', 'hifigan')}
normal = {}
for (part, k), v in state.items():
    if k.endswith('_g'):
        full = state[part, k[:-1] + 'v']
        normal[part, k[:-2]] = full * (v / full.flatten(1).norm(dim=1).reshape(v.shape))


def find(a):
    for (part, k), v in [*state.items(), *normal.items()]:
        if v.numel() != a.size or v.dtype != torch.float32:
            continue
        v = v.numpy()
        names = [k + '_g', k + '_v'] if (part, k) in normal else [k]
        entry = lambda: {'file': part, 'from': [where[part][n][:2] for n in names], 'shape': list(a.shape)}
        if v.shape == a.shape and np.allclose(v, a, atol=1e-6):
            # Saved on its side, as the table of positions is.
            return entry() | ({'turned': True} if where[part][names[0]][2] else {})
        if v.ndim == 2 and v.T.shape == a.shape and np.allclose(v.T, a, atol=1e-6):
            return entry() | {'turned': True}


offset = 0
for graph in ('read', 'speak'):
    m = onnx.load(f'{out}/{graph}.onnx')
    for t in [*m.graph.initializer] + [a.t for n in m.graph.node if n.op_type == 'Constant' for a in n.attribute if a.name == 'value']:
        a = numpy_helper.to_array(t)
        if a.size < 64:
            continue
        hit = find(a)
        assert hit, f'{t.name} {a.shape} is not in the model'
        size = a.size * 4
        t.ClearField('raw_data'); t.ClearField('float_data')
        t.data_location = onnx.TensorProto.EXTERNAL
        del t.external_data[:]
        for key, value in {'location': 'hindi-weights.bin', 'offset': offset, 'length': size}.items():
            t.external_data.add(key=key, value=str(value))
        weights[offset] = hit | {'at': offset}
        offset += size
    onnx.save(m, f'{out}/{graph}.onnx')
json.dump({'size': offset, 'letters': tts.tts_model.tokenizer.characters.vocab, 'weights': list(weights.values())}, open(f'{out}/weights.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('weights', len(weights), offset)
