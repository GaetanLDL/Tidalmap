"""Lossless terrain and spill centimetres. One Zstandard frame per grid."""
import ctypes as c
import ctypes.util
import numpy as np

lib = c.CDLL(ctypes.util.find_library('zstd') or 'libzstd.so.1')
size = c.c_size_t
for name, args in [('compressBound', [size]), ('compress', [c.c_void_p, size, c.c_void_p, size, c.c_int]),
                   ('decompress', [c.c_void_p, size, c.c_void_p, size])]:
    fn = getattr(lib, 'ZSTD_' + name)
    fn.argtypes = args
    fn.restype = size

def delta(values):
    diff = values.copy()
    diff[:, 1:] -= values[:, :-1]
    zig = (diff << 1) ^ (diff.view(np.int16) >> 15).astype('uint16')
    return zig.astype('uint8').tobytes() + (zig >> 8).astype('uint8').tobytes()

def base(z):
    return np.clip(z.astype('int32') - 32168, 0, 1401).astype('uint16')

def encode(data):
    a, r = np.split(data, 2)
    z = a[:, :, 0].astype('uint16') * 256 + a[:, :, 1]
    spill = r[:, :, 1].astype('uint16') * 256 + r[:, :, 2]
    raw = delta(z) + delta(spill - base(z))
    return compress(raw)

def compress(raw):
    out = c.create_string_buffer(lib.ZSTD_compressBound(len(raw)))
    n = lib.ZSTD_compress(out, len(out), raw, len(raw), 4)
    if n > len(out):
        raise ValueError('Zstandard compression failed')
    return out.raw[:n]

def decode(frame, n):
    raw = np.empty((4, n, n), dtype='uint8')
    if lib.ZSTD_decompress(raw.ctypes.data, raw.nbytes, frame, len(frame)) != raw.nbytes:
        raise ValueError('Invalid terrain frame')
    def restore(lo, hi):
        zig = lo.astype('uint16') | (hi.astype('uint16') << 8)
        return np.cumsum((zig >> 1) ^ (-(zig & 1)), axis=1, dtype='uint16')
    z = restore(*raw[:2])
    return z, restore(*raw[2:]) + base(z)
