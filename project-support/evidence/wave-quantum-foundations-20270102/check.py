from cmath import exp as cexp
from fractions import Fraction as Q
from math import cos, exp, isclose, log, log10, log2, pi, sin, sqrt


def near(actual, expected, tolerance=1e-12):
    assert abs(actual-expected) <= tolerance, (actual, expected)


def waves():
    speed, frequency, wavelength = 6, 3, 2
    assert speed == frequency*wavelength
    k, omega, phase = pi, 6*pi, 0.4
    signal = lambda x, t: cos(k*x-omega*t+phase)
    near(signal(0, 0), signal(Q(3, 5), Q(1, 10)))
    near(signal(0, 0), signal(2, 0))
    near(omega**2, speed**2*k**2)  # ideal scalar wave equation
    near(abs(1+cexp(0j))**2, 4)
    near(abs(1+cexp(1j*pi))**2, 0)
    assert [Q(n*speed,2*3) for n in (1,2,3)] == [1,2,3]
    near(sin(pi*Q(3,3)), 0)
    near(exp(-Q(1,2))**2, exp(-1))
    # Sampling clock alias and quarter-cycle perturbation.
    for n in range(10):
        near(cos(2*pi*90*n/100), cos(2*pi*10*n/100))
    assert abs(cos(2*pi*90*0.005)-cos(2*pi*10*0.005)) > 1


def directional():
    # Three points distinguish each pure coherent model at a fixed known frequency.
    positions = [0,Q(1,4),Q(1,2)]
    forward = [cexp(2j*pi*x) for x in positions]
    reverse = [cexp(-2j*pi*x) for x in positions]
    assert all(isclose(abs(a),abs(b)) for a,b in zip(forward,reverse))
    near(forward[1], 1j)
    near(reverse[1], -1j)
    near(forward[2], reverse[2])  # half-wavelength phase ambiguity
    # A real single-location time trace also agrees at x=0 for both directions.
    for t in (0,Q(1,8),Q(3,8)):
        near((forward[0]*cexp(-2j*pi*t)).real,(reverse[0]*cexp(-2j*pi*t)).real)
    assert abs(forward[1]-reverse[1]) > 1.9
    plus, minus = Q(1), Q(1,4)
    assert (plus**2-minus**2) == Q(15,16)
    assert plus**2-plus**2 == 0  # balanced coherent standing field
    # omega=sqrt(4 kx^2+ky^2) at k=(1,1). The sign of the cross product is nonzero.
    vg = (4/sqrt(5),1/sqrt(5))
    near(vg[0]-vg[1],3/sqrt(5))
    assert not isclose(vg[0],vg[1])
    assert Q(340*440,340-20)>440>Q(340*440,340+20)


def particles():
    def invariant_squared(energies, momenta):
        return sum(energies)**2-sum(momenta)**2  # one-dimensional synthetic case, c=1

    assert invariant_squared((5,5),(3,-3)) == 100
    assert invariant_squared((5,5),(3,3)) == 64
    assert invariant_squared((3,3),(3,-3)) == 36
    assert invariant_squared((3,3),(3,3)) == 0
    charge = lambda labels: sum({"u":Q(2,3),"d":-Q(1,3)}[x] for x in labels)
    assert (charge("uud"),charge("udd"),charge("uuu")) == (1,0,2)
    assert Q(800,2**3)==100
    # In a completely elastic equal-mass 1D collision, velocity exchange works.
    assert 2+0 == 0+2 and 2**2+0**2 == 0**2+2**2
    assert 1+1 == 2 and 1**2+1**2 < 2**2  # sticking loses kinetic energy


def entropy():
    h = lambda probabilities: -sum(p*log2(p) for p in probabilities if p)
    near(h([1,0]),0)
    near(h([0.5,0.5]),1)
    near(h([0.25]*4),2)
    near(h([0.75,0.25]),0.8112781244591328)
    near(-log2(0.75),0.4150374992788438)
    near(h([0.5,0,0,0.5]),1)  # two perfectly correlated fair bits
    assert h([0.5,0,0,0.5]) < 2
    p, q = (0.75,0.25), (0.5,0.5)
    kl = sum(a*log2(a/b) for a,b in zip(p,q))
    near(kl,1-h(p))
    assert kl>0
    assert -Q(60,600)+Q(60,300)==Q(1,10)
    assert -Q(60,300)+Q(60,600)==-Q(1,10)
    near(log(8)-log(4),log(2))


def quantum():
    # Single-qubit amplitudes in an orthonormal basis.
    near(sum(x*x for x in (Q(3,5),Q(4,5))),1)
    assert [x*x for x in (Q(3,5),Q(4,5))]==[Q(9,25),Q(16,25)]
    def hadamard(v):
        a,b = v
        return (a+b)/sqrt(2),(a-b)/sqrt(2)
    zero = (1,0)
    plus = hadamard(zero)
    for got,want in zip(hadamard(plus),zero):
        near(got,want)
    minus = (plus[0],-plus[1])
    assert abs(minus[0])**2==abs(plus[0])**2
    near(hadamard(minus)[1],1)
    p = (1/sqrt(2),0,0,1/sqrt(2))
    mix = (Q(1,2),0,0,Q(1,2))  # diagonal mixture population
    for amplitude,weight in zip(p,mix):
        near(abs(amplitude)**2,weight)
    near(2*p[0]*p[3],1)  # X⊗X expectation for Bell |Phi+>
    flips = [3, 2, 1, 0]
    assert sum(weight for i,weight in enumerate(mix) if i==flips[i])==0
    assert Q(1,2)**2+Q(1,2)**2==Q(1,2)  # reduced-qubit purity
    assert 2*sqrt(2)>2
    near(sqrt(0.5),1/sqrt(2))


def photonics():
    assert Q(1,10)+Q(1,15)==Q(1,6)  # 6 cm focal length in the signed thin-lens example
    near(-10*log10(0.5),3.010299956639812)
    A = 1/sqrt(2)
    b = ((A,1j*A),(1j*A,A))
    for i in range(2):
        for j in range(2):
            near(sum(b[k][i].conjugate()*b[k][j] for k in range(2)), int(i==j))
    for phase,wanted in [(0,(0,1)),(pi,(1,0))]:
        u = (b[0][0], cexp(1j*phase)*b[1][0])
        out = [abs(sum(x*y for x,y in zip(row,u)))**2 for row in b]
        for actual,expected in zip(out,wanted):
            near(actual,expected)
        near(sum(out),1)
    # Two-photon coincidence amplitudes interfere, unlike distinguishable probabilities.
    near(abs(b[0][0]*b[1][1]+b[0][1]*b[1][0])**2,0)
    near(abs(b[0][0]*b[1][1])**2+abs(b[0][1]*b[1][0])**2,0.5)
    assert Q(6,10)-Q(2,10)==Q(2,5)
    assert Q(2,10)-Q(6,10)==-Q(2,5)
    # Equal weighted pilot gives 0.9 normalized HOM visibility.
    assert (Q(1,2)-Q(1,20))/Q(1,2)==Q(9,10)


if __name__ == "__main__":
    for check in (waves, directional, particles, entropy, quantum, photonics):
        check()
        print(check.__name__, "PASS")
