import math


class Turtle:
    u = v = 0

    def __getattr__(self, n):
        return lambda *a, **k: None

    def goto(self, x, y):
        self.u, self.v = x, y

    def xcor(self):
        return self.u

    def ycor(self):
        return self.v

    def setx(self, x):
        self.u = x

    def sety(self, y):
        self.v = y

    def distance(self, t):
        return math.hypot(self.u - t.u, self.v - t.v)


Screen = Turtle
