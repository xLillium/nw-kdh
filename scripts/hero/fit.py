"""Fit animated finger closures on the measured mesh, away from the render loop.

The runner's grip has to work with three different kinds of support. Work in a
mirrored coordinate frame centred on each wrist. Radii, contact residuals and
the reduced triangle mesh for the grip solver are all in millimetres.
"""
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from skin import ART, Skin


class Hand:
    def __init__(self, body, side):
        name = 'LeftHand' if side > 0 else 'RightHand'
        self.name = name
        digit = [name+d for d in ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb')]
        indices = [body.id[d+str(n)] for d in digit for n in (1, 2, 3)]
        self.groups = [[body.id[d+str(n)] for n in (1, 2, 3)] for d in digit]
        low = body.where(name)
        self.n = int(low.sum())
        dt = np.arange(len(low))
        dt[low] = np.arange(self.n)
        faces = dt[body.tri[low[body.tri].all(axis=1)]]
        self.edges = np.unique(np.sort(np.vstack((faces[:, :2], faces[:, 1:], faces[:, [0, 2]])), axis=1), axis=0)
        origin = body.P[body.id[name]]
        mirror = np.array([side, 1, 1]) * 1000
        self.joints = (body.P[indices] - origin) * mirror
        self.vertices = (body.position[low] - origin) * mirror
        self.weights = np.zeros((self.n, 15))
        for i, index in enumerate(indices):
            self.weights[:, i] = ((body.joints[body.ji[low]] == index) * body.jw[low]).sum(axis=1)
        self.residual = self.vertices * (1 - self.weights.sum(axis=1)[:, None])
        self.weighted = np.concatenate((self.vertices, np.ones((self.n, 1))), -1)[:, None, :] * self.weights[..., None]
        self.mask = [np.isin(body.owner[low], f) for f in self.groups]
        self.knuckles = [np.isin(body.owner[low], f[1:]) for f in self.groups]
        self.central = np.isin(body.owner[low], [body.id[name]]) & (self.vertices[:, 0] > (74 if side > 0 else 56))

    def apply(self, x):
        degrees = x[:12].reshape(4, 3)
        vec = np.zeros((15, 3))
        vec[:12, 2] = -degrees.flatten()
        vec[12:, 1] = x[12:15]
        r = Rotation.from_rotvec(np.deg2rad(vec)).as_matrix()
        r[12:] = r[12:] @ Rotation.from_euler('z', -x[15:18,None], degrees=True).as_matrix()
        t = self.joints - np.einsum('nij,nj->ni', r, self.joints)
        for k in (1, 2):
            t[k::3] = t[k-1::3] + np.einsum('nij,nj->ni', r[k-1::3], t[k::3])
            r[k::3] = r[k-1::3] @ r[k::3]
        p = self.residual + np.einsum('ijk,nik->nj', np.concatenate((r, t[..., None]), axis=2), self.weighted)
        return np.vstack((p, (p[self.edges[:, 0]] + p[self.edges[:, 1]]) * .5))

    def fit(self, mode, left):
        width = 91 if left else 71
        if mode == 'ledge':
            prior = np.array([*[59, 15, 2]*4, 6, 8, 4, 9, 6, 4, 72, -106 if left else -86, -86.], float)
            minimum = [*[34, 0, 0]*4, 0, -30, -30, -20, -35, -30, 52, -136, -119]
            maximum = [*[90, 45, 28]*4, 60, 30, 30, 50, 40, 35, 91, -55, -52]
        else:
            prior = np.array([*[62, 70, 38]*4, 75, 4, 4, 26, 28, 12, width, -37], float)
            minimum = [*[32, 24, 2]*4, 28, -30, -30, 0, -12, -12, width-13, -47]
            maximum = [*[90, 97, 77]*4, 99, 40, 30, 66, 75, 68, width+18, -30]

        def clearance(x):
            p = self.apply(x)
            if mode == 'ledge':
                a = np.deg2rad(x[-3])
                y = p[:, 0]*np.sin(a) + p[:, 1]*np.cos(a) + x[-2]
                z = p[:, 0]*np.cos(a) - p[:, 1]*np.sin(a) + x[-1]
                return np.maximum(y, -50-z)
            return np.hypot(p[:, 0]-x[-2], p[:, 1]-x[-1]) - float(mode)

        def score(x):
            d = clearance(x)
            vertex = d[:self.n]
            gaps = np.array([vertex[m].min() for m in self.mask])
            ends = np.array([vertex[m].min() for m in self.knuckles])
            main = vertex[self.central].min()
            if mode == 'ledge':
                gaps, ends, main = gaps[:4], ends[:4], 0.
            return np.concatenate((
                np.minimum(0, d - .42) * 4,
                (gaps - .68)*1.5, (ends - .92)*.55,
                [(main - 1.05)*.64],
                (x - prior) / np.array([*[15, 16, 16]*4, 21, 21, 21, 17, 26, 26,
                                     *([10, 4, 6] if mode == 'ledge' else [6, 6])]),
            ))

        out = least_squares(score, prior, bounds=(minimum, maximum), max_nfev=135, ftol=1.e-7, xtol=1.e-6)
        d = clearance(out.x)
        gaps = [round(float(d[:self.n][m].min()), 3) for m in self.mask]
        print(self.name, mode, 'cost', round(out.cost, 3), 'min', round(d.min(), 3),
              'gaps', gaps, 'params', out.x.round(3).tolist(), flush=True)
        return out.x


if __name__ == '__main__':
    body = Skin()
    values = {}
    for s in (1, -1):
        H = Hand(body, s)
        for k in ['24', '22', 'ledge']:
            values[H.name + k] = H.fit(k, s > 0)
    np.savez(ART/'hand-fit.npz', **values)
