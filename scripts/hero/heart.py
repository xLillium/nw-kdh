"""Fit a chest-level two-hand heart to Rumi's actual finger lengths.

The two wrist origins differ by almost two centimetres. Solve the nail and
thumb contacts on each half of a mirrored vertical plane, in millimetres.
Nothing from scipy is shipped in the game. Run with python scripts/hero/heart.py.
"""
from fit import Hand, Skin, Rotation, np, least_squares
from scipy.spatial import cKDTree


def surface(h,values):
    pitch, yaw, roll, *centre = values[18:]
    m = Rotation.from_euler('YZX', [180+yaw, pitch, roll], degrees=True).as_matrix()
    return h.apply(values[:18])[:h.n].dot(m.T) + centre


def gesture(h, positive, guess=None):

    prior = np.array([43, 54, 35, 44, 58, 38, 42, 59, 38, 40, 58, 38,
                      9, -4, 3, 54, 10, 4,
                      56, 32, 18, 116 if positive else 102, -52 if positive else -37, -8], float)
    width = np.array([*[14, 14, 15] * 4, 16, 16, 15, 11, 12, 14, 10, 13, 13, 18, 16, 22])
    lo = [*[4, 12, 6] * 4, -10, -24, -23, 24, -15, -20, 33, -2, -13, 77, -80, -58]
    hi = [*[75, 95, 74] * 4, 65, 36, 36, 71, 46, 34, 79, 58, 55, 144, -12, 41]
    near = [h.knuckles[i] for i in [0,4]]

    # A stable soft minimum helps line up the pads as the nearest triangle
    # changes. The final distances below are measured on the hard surface.
    def pad(p):
        weight = np.exp(-(p[:,0] - p[:,0].min()) * .84)
        return np.average(p[:,1:], axis=0, weights=weight)

    def loss(x):
        p = surface(h,x)
        gaps = [p[m, 0].min() for m in h.mask]
        contact = np.hstack([pad(p[m]) for m in near])
        crown = np.array([p[m,1].max() for m in h.mask[:4]])
        index = p[h.mask[0]]
        others = p[h.mask[1]|h.mask[2]|h.mask[3]]
        thumb = p[h.mask[4]]
        return np.concatenate((
            (x-prior)/width,
            np.minimum(0,p[:,0]-.135)*8,
            (np.array(gaps) - [.24,1.25,8,19,.24]) * [5,.42,.18,.16,5.],
            (contact-[19,12,-38,-14])/[1.7,1.5,1.7,1.5],
            (crown - [53,55,53,49])/4,
            # Keep the middle fingers behind the bowed visible outline.
            np.minimum(0,others[:,1]-(9.+.47*others[:,0]))*.063,
            np.maximum(0,thumb[:,1] - (-30+.68*thumb[:,0]))*.12,
            np.minimum(0,index[:,1]-(8.+.42*index[:,0]))*.035,
            [(index[:,0].max()-54)/7,
             (index[:,0][np.argmax(index[:,1])]-29)/6,
             (thumb[:,1].min()+45)/4]
        ))
    out = least_squares(loss,prior if guess is None else guess,bounds=(lo,hi),max_nfev=121,ftol=1.e-7,xtol=1.e-6)
    return out.x


def join(a,b,left,right):
    seed=np.r_[left,right]
    def gaps(p,q):
        return np.array([cKDTree(p[a.knuckles[i]]).query(q[b.knuckles[i]])[0].min() for i in (0,4)])
    def loss(offset):
        l,r=(seed+offset).reshape(2,24)
        p=surface(a,l)
        q=surface(b,r)
        return np.r_[offset/4, np.minimum(p[:,0]-.12,0)*80, np.minimum(q[:,0]-.12,0)*80,
                     (gaps(p,q*[-1,1,1])-.4)*4]
    sol=least_squares(loss,np.zeros(48),max_nfev=90,ftol=1.e-6,xtol=1.e-6)
    l,r=np.round((seed+sol.x).reshape(2,24),4)
    p=surface(a,l)
    q=surface(b,r)
    print('nearest',gaps(p,q*[-1,1,1]).round(3),'crossover clearance',p[:,0].min(),q[:,0].min())
    print('left',l.tolist())
    print('right',r.tolist())


if __name__ == '__main__':
    body=Skin()
    a,b=Hand(body,1),Hand(body,-1)
    join(a,b,gesture(a,True),gesture(b,False))
