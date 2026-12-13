"""Read the supplied glTF skin directly for fit and contact checks (numpy)."""
from pathlib import Path
import json
import struct
import numpy as np
from scipy.spatial.transform import Rotation

BASE = Path(__file__).resolve().parents[2]
ART = BASE / 'artifacts' / 'hero'
ART.mkdir(parents=True, exist_ok=True)


class Skin:
    def __init__(self):
        raw = (BASE / 'public' / 'hero' / 'rumi.glb').read_bytes()
        n = struct.unpack_from('<I', raw, 12)[0]
        self.g = json.loads(raw[20:20+n])
        self.data = raw[28+n:]
        self.nodes = self.g['nodes']
        self.names = [n.get('name', '').replace('mixamorig:', '') for n in self.nodes]
        self.id = {n: i for i, n in enumerate(self.names)}
        self.parent = {k: i for i, n in enumerate(self.nodes) for k in n.get('children', [])}
        self.order = []

        def walk(i):
            self.order.append(i)
            for k in self.nodes[i].get('children', []):
                walk(k)
        for i in self.g['scenes'][0]['nodes']:
            walk(i)
        self.r = Rotation.from_quat([n.get('rotation', [0, 0, 0, 1]) for n in self.nodes]).as_matrix()
        self.t = np.array([n.get('translation', [0, 0, 0]) for n in self.nodes], float)
        self.R, self.P = self.fk(self.r, self.t)
        skin = self.g['skins'][0]
        self.joints = np.array(skin['joints'])
        self.ibm = self.acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
        p = self.g['meshes'][0]['primitives'][0]
        self.tri = self.acc(p['indices']).reshape(-1, 3)
        attr = p['attributes']
        self.position = self.acc(attr['POSITION']).astype(float)
        self.ji = self.acc(attr['JOINTS_0']).astype(int)
        self.jw = self.acc(attr['WEIGHTS_0']).astype(float)
        self.owner = self.joints[self.ji[np.arange(len(self.position)), self.jw.argmax(1)]]

    def acc(self, idx):
        a = self.g['accessors'][idx]
        b = self.g['bufferViews'][a['bufferView']]
        n = dict(VEC2=2, VEC3=3, VEC4=4, MAT4=16, SCALAR=1)[a['type']]
        t = np.dtype({5121:'u1', 5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']])
        offset = b.get('byteOffset', 0) + a.get('byteOffset', 0)
        data = np.ndarray((a['count'], n), t, buffer=self.data, offset=offset,
                          strides=(b.get('byteStride', t.itemsize * n), t.itemsize)).copy()
        return data[:, 0] if n == 1 else data

    def fk(self, r, t):
        R = np.empty_like(r)
        P = np.empty_like(t)
        for i in self.order:
            if i in self.parent:
                p = self.parent[i]
                R[..., i, :, :] = R[..., p, :, :] @ r[..., i, :, :]
                P[..., i, :] = P[..., p, :] + np.einsum('...ij,...j->...i', R[..., p, :, :], t[..., i, :])
            else:
                R[..., i, :, :], P[..., i, :] = r[..., i, :, :], t[..., i, :]
        return R, P

    def where(self, *prefixes):
        return np.isin(self.owner, [i for i, n in enumerate(self.names) if n.startswith(prefixes)])

    def deform(self, R, P, mask=slice(None)):
        m = R[self.joints]
        rot = m @ self.ibm[:, :3, :3]
        pos = P[self.joints] + np.einsum('nij,nj->ni', m, self.ibm[:, :3, 3])
        tf = np.concatenate((rot, pos[..., None]), axis=-1)
        w = np.einsum('nkij,nk->nij', tf[self.ji[mask]], self.jw[mask])
        return np.einsum('nij,nj->ni', w[:, :, :3], self.position[mask]) + w[:, :, 3]
