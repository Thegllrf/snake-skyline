import numpy as np


class Net:
    def __init__(self):
        self.p = []
        for a, b in [(12, 128), (128, 128), (128, 128), (128, 4)]:
            s = (6 / (a + b)) ** 0.5
            self.p.extend(
                [np.random.uniform(-s, s, (a, b)).astype("f"), np.zeros(b, "f")]
            )
        self.m = [np.zeros_like(p) for p in self.p]
        self.v = [np.zeros_like(p) for p in self.p]
        self.t = 0

    def predict(self, x):
        x = x.astype("f")
        self.h = [x]
        for i in range(0, 8, 2):
            x = x @ self.p[i] + self.p[i + 1]
            if i < 6:
                x = np.maximum(x, 0)
                self.h.append(x)
        y = np.exp(x - x.max(1, keepdims=True))
        return y / y.sum(1, keepdims=True)

    predict_on_batch = predict

    def fit(self, x, y, **kw):
        perm = np.random.permutation(len(x))
        for j in range(0, len(x), 32):
            idx = perm[j : j + 32]
            z = self.predict(x[idx])
            g = (z - y[idx]) * (0.5 / len(idx))
            g = z * (g - (g * z).sum(1, keepdims=True))
            self.t += 1
            lr = 0.00025 * (1 - 0.999**self.t) ** 0.5 / (1 - 0.9**self.t)
            for i in (6, 4, 2, 0):
                h = self.h[i // 2]
                dw = h.T @ g
                db = g.sum(0)
                if i:
                    g = (g @ self.p[i].T) * (h > 0)
                for k, d in [(i, dw), (i + 1, db)]:
                    self.m[k] *= 0.9
                    self.m[k] += 0.1 * d
                    self.v[k] *= 0.999
                    self.v[k] += 0.001 * d * d
                    self.p[k] -= lr * self.m[k] / (np.sqrt(self.v[k]) + 1e-7)
