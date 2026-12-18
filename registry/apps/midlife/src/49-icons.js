/* 中年修炼手册 / MidLife: every icon, 20 x 20 in the four tones, drawn from shapes by a small script and packed
   here as runs: each character is one tone (0-3, or clear) and a run of 1-16. The hobbies' icons go in ML.ICON
   (with the lock), the home screen's in ML.UI. MIT License. Copyright (c) 2026 Haowei Wu. */
(function () {
  var AL = "", c;
  for (c = 40; c < 127; c++) if (c !== 60 && c !== 92) AL += String.fromCharCode(c);
  function unpack(s) {
    var px = "", i, k, rows = [];
    for (i = 0; i < s.length; i++) {
      k = AL.indexOf(s.charAt(i));
      px += new Array((k % 16) + 2).join("0123.".charAt(k >> 4));
    }
    for (i = 0; i < 20; i++) rows.push(px.substr(i * 20, 20));
    return LoGame.sprite(rows);
  }
  function all(o) { var r = {}; for (var id in o) r[id] = unpack(o[id]); return r; }
  ML.ICON = all({
  fish: "yyyyyo-v(_(n(n(]8[(l(I(l(^8](j(J(k(_8^(K(j([)Z8^L(j(_8_L(k)YK8LZ(K(l(YK8LY(j(J(m(I>I(l(I(n(Z8[(n(p-yyyyyq",
  tea: "ys8n8w8n8u8n8w8n8yyl)yj(9(v+9,p)C)m(G(l(ZCY(n(T(o(d(q(c(r(P(p7l(X(l7yo",
  foot: "yt8ym8l8w8n8w8l8ym8t2p)d)m(ZSZ(l(JdI(m(K8K8K8J(n6m(K8K8K8J(n(J8K8K8I(o(J8K8K8I(o(J8K8K8I(p4o(J8K8K8I(p3yq",
  beads: "yv*w*[*s(J^J(q(IYJ[IYJ(p(L[L(o(YK,KY(m([)n)[(k(^(n(^(k([(p([(m(Y(r(I(m(YJ(p(YJ(k(M(n(M(k(K)n)K(m(I[,[I(o(]K](p(]9J[(q(ZI9JZ(s*9I*w*q",
  cup: "o/t(@(s(@(s(@(s1s1r(K`(q(K`(q(K`(q(B(q(K`(q(K`(q(KZ(](q(K`(q(K](Z(q(KY(^(q(K`(q(K`(q(K`(r1n",
  quit: "yyyyk*:*l8o(:l:(q(9p9(k8l(8(8r8(m(9j(8q:l(8+8/8(k)8](8[L8(k(8_(8ZL9k(8`(8YL9k(8a(8L9l(808*8(l(8r(8k8(l(9r(:(m(8s(8(o(9p9(q(:l:(s*:*n",
  video: "yr2r(Q(r(b(r(b(r(b(r([(^(r([)](r([*[(r([+Z(r([*[(r([)](r([(^(j(p(a(8(8(o(a(:(o(b(8(p(Q)q(K:K(r2yq",
  gacha: "yq4p(d(o8(Y0Y(p(Y(KYK(Y(p(Y(KYK(Y(p(Y(KYK(Y(j8n(Y(J[J(Y(p(b(Y(p(Y([)YI(Y(p(Y(I]J(Y(p(Y(I^I(Y(p(Y(IZIZI(Y(p(Y(IYKYI(Y(p(Y(O(Y(n8j(Y(O(Y(p(Y0Y(k8m(d(p4yp",
  novel: "yyyo)r+k,n+])[,j(f)[)b8[)[)ZMZ8YJ)IZ)b8[(])ZMZ8YMZ)b8a)ZMZ8YMZ)b8a)ZMZ8YMZ)b8a)b8a(j+^8]+o+Y8+w)yv",
  veg: "p)9(w(J9(w(J9(w(J9(w(J)j*t(J(j(K(s(IZ(J8J(s(ZJ9K(r(ZK8K(m-ZK9J(l(H(k(:(9(9(9(:(l(9(9(9(9(9(m(V(m(9(9(9(9(9(m(9(9(9(9(9(n(8(9(9(9(8(o(8(9(9(9(8(p(j)j)j)j(yq",
  cook: "yyj*y+x(8(y(8(y)8(v*I8I)t(Z(8JZ(o(l(Z(KZ(n(87)j(E,k(D(p(B(r1s(j(j(j(j(j(s(j(j(j(j(t8j8j8j8j8yyyyk",
  dishes: "w:yj8j8yj;p(l(l(k8j8n(Y(j(I(j(Y(8l8l([(K([(8j8m([(K([(j8n([(K([(p([(K([(k8m(K(K(K(o(YIYMYIYIY(o(K(K(K(p([(K([(p([(K([(n(j)Z(J)Y(Y)k7,HH@7+ym",
  baijiu: "m(;(w(;(w(;(v(_(u(_(u(_(t(a(r(b(r(c(q(c(q(Z>Z(q(Z8]8Z(q(Z>Z(j,k(Z8L8Z)^(j(Z>Z)YKY(j(Z>Z)^(j(c(j([(k(c(j([(k(c(j([(l1l*k",
  watch: "o(>(u(>(u(>(u(>(v.u)J8J)s(I[([I(q)](])p(I](]I(o)I](]I)n)8]+Y8)n)IbI)o(IbI(p)b)q(I`I(s)J8J)t/u(>(u(>(u(>(o",
  golf: "yyj(yk(Y*x(])v(_(u(])v(Y*x)yk(yl(yl(t*n(s([(k(j(s([*I-n)[(L(L)k(J*^(ZL)K`*[Kj(LbL(k)U)n-I-l",
  photo: "yyyyym-v(>(u(>(s4p(ZO0j29(9(8(j(K[K(9(9(8(j(J^J(9(9(8(j(JZ(ZJ(9(9(8(j(J^J(9(9(8(j(K[K(9(9(8(j(Q0j4yyyyk",
  drive: "yyyyj1r(R(p(JaJ(o(IbJ(o(IcI(n(V(l7)k(H(k(8[@[8(k(8[9+9[8(k(H(k7)l+q+m+q+m+q+yys",
  moto: "yyyyr*yk(yl(yl(v-w^(u?(r):K:+m)k9K9)k)k(n:k(k(l(j(k9k(l(k(8k(j(k9k(l(k8(k(j(k9k(l(k9k(j(o(l(o(k)k)n)k)m+p+yo",
  camp: "yyyr8s)o:q(YI(m=p(Z(n:p([I(n8p(]J(u(]J(t(^K(s(_J(r(`K(q(](ZK(p(^)YL(n(_)YM(m(^*ZL(l(_+YK(8(l-m+:(yyr",
  stock: "yn(x(l(wI(l(vI*k(uIj(Y(k(p(lIk(Y(k(p(kI(k(Y(k(o*Ij(k(Y(k(l(k(YIj*j(Y(k(l(k(YIj(8(j*k(k*j(I(j(8(k(l(k(8(jIY(j*k(l(k(8(I*k(p(k(8Ik(l(p(k(I(k(t(kI(x(jIj(x(yl7)yn",
  coffee: "yw8x8m8x8k8x8m8x8k8yyym(B(q(:[;(q(c,m(c(l(m(c(l(m(c(l(m(c,m(c(q3rSoI6IoSn",
  cocktail: "yyj(q6m(e(Z(m(c:(o(YP8Y8q(YO:r(YMY(k(r(YKY(l(s(YIY(y(Y(yk(8(yj(8(yj(8(yj(8(yj(8(w+8*t(@(s(@(t/o",
  earbuds: "yq*o*p([(m([(n(YI[(k(YI[(m(^(k(^(m(^(k(^(n(JY(m(JY(o(J(n(J(p(J(n(J(p(J(n(J(q)p)t(o(v(m(w(m(x(k-t:j(Y(Y(t:j,u(yl(yw",
  charger: "yr)l)v)l)v)l)s4p(d(p(_8](p(^8^(p(]:](p(d(p(S(p(S(p4t(:(x(:(y*q(r(q(s)n)v)k(yj)o",
  cable: "x)yj+y(Z(y(Z(r,k(Z(p)n*Z(o)jI=)Z(o(jI8lJ8+n(jI8nJ8(p(j8pI(8p(j8pI(8p(j8p(j8p(j8(nJj8q(8(IlJj(8n-Mj(8o(L(8m(8p(L)=q(L(w-x+w",
  lure: "yj8yk8(8yk(yl(kH;7+r)yk)yj,w(M(u(O(s(J,J(r(J([(J(r(J([(J(r(J([(J(r(J,I)s(O*s(M(l(8r,m:yk8j",
  teapet: "yyyyyn*n*q(:(l(:(o(9Y9*9Y9(n(8Y(Y=Y(Y8(n(9Y?Y9(n(E(m(=IA(l(G(k(;(?(;(k(;.;(l(G(m(8IAI8(o(=I=(q):I:)nXKsIr",
  offroad: "yyq/j+s(](](r(](^(p(^(^(p(^(^(p(^(_(n7)k(X)j(]P:I)j(]P:*j(J*O*I)j7*k):)l):)l)8Y8)l)8Y8)l):)l):)m,n,o*p*yp",
  lecture: "yn7)k(i(k(YA_(k(i(k(YT+k(f+k(YO^+k(i(k(i(k7)t(yl(w1r(B(q(B(q(A(s(@(s(@(t/o",
  review: "yn(yl(yl(yl(yl(r,n(q(^(m(p(^(Y(l(p([([(l(p(Z(Y(Z(l(p(Y(^(l(m8k(`(l(l8j9j(^(m(k8m8j.l(j8v)k(8w)k(y)j(yl7)yn",
  hifi: "l5o(IC(o(I=(=(o(I:)I):(o(I:(K(:(o(I9(J(J(9(o(I:(K(:(o(I:)I):(o(I;*;(o(I9*I*9(o(I8)M)8(o(I8(O(8(o(I)JY)J*o(I(K*K)o(I)J*J*o(I8(O(8(o(I8)M)8(o(I9*I*9(o(I;*;(o5l",
  nas: "yp5o(IC(o(I18(o(I(`)8(o(I18(o(IC(o(I18(o(I(`)8(o(I18(o(IC(o(I18(o(I(`)8(o(I18(o(IC(o(IZ8J>(o(IZ8J>(o(IC(o5yp",
  router: "s(v(l=l(p(k8k(k8k(p(k8k(k8k(p(t(p(t(p(t(p(t(p(t(m-p,k(^p](k(Z(Z(Z(Z(Z8Y(k(i(k(X(k(X(k7)m)s)o)s)yyt",
  wire: "x(9(x(9(y(9(x(:(m39*l(d=(k(Y0=(l(Y(O(Y)8(m(Y(I(K(I(Y(8(n(Y(I(K(I(Y(8(n(Y(I(K(I(Y)o(Y(O(Y(p(Y(K(K(Y(p(Y(K(K(Y(p(Y0Y(p(d(p4yyyyj",
  wood: "yyt)yj(Z(x(])w(^(w)])w)])v(_-q)^(K(s*Z(K(u(Y)K(v.k7)k(X(k(H(k(X(k7)yyr",
  fix: "yyj)yj(9(x(:(x(:(j*s(=(:t(?(t(?(t(I=(t(I*8)t(I(l(u(I(y(I(y(I(x8(I(x:(x9(9y:yk8yyl",
  reno: "yys4p(S(p(d*n(d(j(n(d(j(n4j(yl(u/mMl(yl(tLl*yj(8(yj(8(yj(8(yj(8(yj(8(yj*yv",
  plane: "t)yj(J(x(K(x(K(o*n(K(p:(m(K(p;(l(K(p;+L,k);e(j)9h)j(e:Y)k(g(j(l,L,k(q(K(o(q(K(x(K(y(K(x(K(y(J(yj)p",
  gym: "yyyyyyn+s+k(9*n+9(k(9(I(n(I)9(k(9(I(n(I)9(k(9(I.I)9(k(9(I.I)9(k(9(I(n(I)9(k(9(I(n(I)9(k(9*n+9(k+s+yyyyyyn",
  marathon: "yw8j8j8yyl+x(](v(^(v(=Y(r*`(o*[>Y(n(g(m(g(m(h(l(YQ_(k(iY(j(H8(j(H8(k7(yyyv",
  cycle: "yyyys+yj(yk(t+m(v>(8t9m9p,9m9*l)l8(8l8(8k)j)l8j)8j8(j8l*m8k)8(l8l)l;+l8l)p)j(p*n)k)n)j)l)m)l)l,o,yys",
  mba: "yyyj)y)9)t*>*o)D)l(H(k(H(l)D)o)@)j(p(@(k(p(@(k(p(@(k(p1k(q/k*p(_(j(K(o(N(j(K(o(_(j(K(o(_(k*p/o",
  declutter: "w(v+l(u(Z(m)m7(l(F(j(k7n5o(T(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(K8J8J8J(o(T(o5yp",
  forum: "yyyyyyyy*v1r(R(q(R-k(S-k(U(m7)k(H(k(9I:I:I:I8(k(8K8K8K8K(k(9I:I:I:I8(k7)yyr",
  code: "yyr7)k(8Y8ID(k(H(k(H(k(H(k(9YE(k(:YD(k(9YE(k(?]=(k(H(k(H(k(H(k(H(k7)pPuPs3yq",
  lang: "ym3q(c(q([(_(q(Z(Y(^(q(Z*^(q(Z(Y(^(q(c(q(`7,B(l)l(9^:(l(m(;Y=(q(9^:(q(9Y8Y8Y:(q(9^:(q(B(q3w)yl(yq",
  instr: "y+y(9(y(9(y+x(jIy(jIu*j(jIu(:)Iu(;(It);(I8(r(=(I9(q(;)I:(p(;*:(q(=(:(r(A(r(A(r(8,:(s(?(u(=(w,s",
  brush: "yyn*yj*yJ(yJ(yJ(yJ(yjI(yjJ(v)jJ(v*J(w,r1s(>(8(s(:*9(s(9,8(s(9,8(s(:*9(s1yv",
  draw: "yyp(yk(8yk(8o.n8n)`)k(8m([:ZIZ)8m(]:YKZ(8l([(_I[8(l(Z*a(8(l([(a(8Y(k(f(8Z(k([8a8Z(l(Z:^)8Z(l([8^(j([(m(`(l(Y(o(`(j(Y(q)_(j(t-yu",
  dance: "yyw/u(o(u(o(u(o(p7)k(H(k(>+>(k(>(Z(>(k(:(9+9(:(k(8,;,8(k(8(K(;(K(8(k*K)Y8Y(K*k(8(K(;(K(8(k(8,;,8(k(:(@(:(k7)yyr",
  taichi: "yt.t*^*q)a*o(c+m)^*[+l(_*[+k)`(],j(e-j(d.j(a1j(_3j(^4j)[+Y0k([*[.l)Z*[.m([2o)Y1q2t.o",
  silence: "yyx.t)`)q(d(o(f(n(f(m([)])](l(h(l(YIdIY(l(KbK(l(YIdIY(l(]8Z8Z8](l(Z)8)8)8([(m([8Z8Z8[(n(f(o(d(q)`)t.ys",
  chess: "ym7,K8K8K8K8J)K8K8J*J8J)J*J8I)Y)I8J)9*;([(;)J*J8I)Y)I8J)K8J*I*J8J)K8I)Y,J8J)=([+=)K8I)Y,J8J)K8J*J8J*I)K8J*J8I)Y+>*;([*K8J*J8I)Y+K8K8K8J*I)K8K8K8K8J)H97,ym",
  stargaze: "yy)r8p(Z(p8(8n(Z(r8n([(w8([(v8(8[(w8(])j)s(_(Z(s(`(o8n(^(o8(8n,q8s8yk8(8v8m8v8(8yk8yuH;ym",
  garden: "yyyl,w(^(q,`(o(^(^(o(_-q(^(w-yl(u5n(O(N(m(V(n(D(p(B(q(B(q(B(r(@(s(@(t/o",
  tea2: "yyyjIymIykIymIyl(v-I-o(U(n(_I^(p(c(q(c(q(c(q(c(q(c(r(a(s(a(t/sEpEl",
  shrug: "yyyyn*x)[)u(`(o(m(`(m(j(l(Z([(Z(l(j)k(b(k)l(j(Y(^(Y(j(o(j(Y,Y(j(p(j(`(j(p(k)[)k(q(l*l(r2r(A(r(A(r(A(r(A(yq",
  aquarium: "yyyv7)k(i(k(i(k(e*Y(k(T(I(I(k(MZKYI*I(k(L]IZM(k(LY(ZIZM(k(J8JZKYIYK(k(J8S(I(k(J8S(I(k(J8S(I(k(H(k(H(k7)yyr",
  bird: "yyyyn*yj(j(yj*v+l+p6n(v(n(v(n(k(k[k(k(n(k(jZ(Zj(k(n(k(j]8j(k(n(k(j^j(k(n(k(k[k(k(n(jBk(n(k(k(j(k(k(n(k(k(j(k(k(m7(yn",
  gecko: "yv*y(K(t(k(I(I(I(k(o(I(j(M(j(I(o(I)M)I(q(J(K(J(s)M)u(J8J(v(M(v(K8I(v(I8K(v(M(u)M)s(J(K(J(q(I)j(I(j)I(o(I(m(I(k(I(o(o(I(k(w(I(yk(I(n",
  bugs: "p(n(w(l(t,l,n)])j)])k(a(a(j([8[8(]8[(j(Z:Z8([:Z(j([8[8(]8[(j(`8(a(j(`8(a(k)](8*])n(K(8(j(K(o(M8)M(m(N8(O(l(N8(O(l(N8(O(m(M*M(o(K(l(K(q*n*yq",
  sun: "yw8yl8w8r8s8j,j8u(^(u(`(t(`(q9j(`(j9q(`(t(`(r(k(^(t(8j,j8s(r8s2q(m8l(r(r(r(s(p(t(o(v(l",
  philo: "yyx.t)`)q([*^(o([([(^(n(`(^(m(_)`(l(_(a(l(h(l(_(a(l(h(l(h(l(h(m(f(n(f(o(d(q)`)t.ys",
  zen: "yv*y([(w(^(v(^(v(^(w([(w-v(N(t(O(t(P(s(P(r(Q(q)R(j(n):+;)m(G(k(H8(k(G(m)C)p2m",
  quantum: "yyv:n:r=j=r9j=j9r8m8m8r8l8j8l8r2o+8j,j8+k*k9([(9k-l9([(9k*j*k9([(9k*k+8j,j8+o2r8l8j8l8r8m8m8r9j=j9r=j=r:n:yq",
  oldphone: "n1s1s)_)j:o)LZ)8l8n)_)8l8n)_)8l8n1j:o(@(s1s1s(P(s(ZIZIZ(s(ZIZIZ(s(P(s(ZIZIZ(s(ZIZIZ(s(P(s(ZIZIZ(s(ZIZIZ(s1n",
  lock: "yyyyo(yj)j)w(n(u(p(t(p(t(p(r3q(B(q(B(q(;);(q(;);(q(;);(q(B(q(B(q3yyu",
  cloud: "u(y*Y*u(Y(^(s(Z(_(p)[(_(o(^(_(n(_(`(m(](Y(Y(^(l(_*`(l(_(a(l(h(l(g(n*Y-[(r-j*s(Y9Y(w(;(w(Y9Y(w(;(w-yt",
  flea: "yn8o(u9m(Y(s8k8k([(r8l8(^(u(8Y*Z(s([(Y([(q(]*](p(e(p(`8](p(^8Y8](p(^8Y8[(q(ZIZ8Y8Y(s(ZIZ8Y(u(ZIZ(w([(y(Y(yk(yyy",
  vibe: "y(m5I(m(e,k(f)Il(Z9Y9Y9[)m(f(n(f(n(ZO](n(f(n(f(n*[0p(Z(y(Y(yk(r(x(j,j(v(8(8(v)9(9)v(8(8(v(j,j(x(n",
  solar: "u(j(8(j(u(8,8(u)[)u)^)s(8(^(8s*^)q)I(j([)p)L(j+8(m)J(L(m(l)Q(p(J(L+I(n(P(M(n(K+I)J(p(J(N)r)I)J*s(L*v(I,w(l)yk)w1n"
  });
  ML.UI = all({
  hobbies: "yyx.u(O(s(KZL(q(LZM(p(K[M(p(IaJ(p(J_K(p(K]L(p(J_K(p(JYLYK(q(Q(r(8M9(r(;):(r(;);(q(;);(p(=);(p(8*8)8*8(p(l(k(l(m",
  chats: "ym4p(d(p(d(p(d(p(Z(Z(Z(Z(p(d(p(d(p(_7,S(l)k(S(l(l(S(p(J(J(J(J(p(S(p(S(p(S(p4w)yl(yq",
  shelf: "l*y([(x([(x([(w(](l-n(^(k(L(n(^(k(L(n(^(k(L(o,l-m7,H9(j7)n*m-o(K(l(](n(M(k(](n(M(k(](n(M(k(](o(K(l-l7,H9(",
  books: "7,H9)8Z;Z;J:)8Z8J8Z8)8J8Z)8Z8J8Z8)8J8Z)8Z8J8Z8)8J8Z)8Z8J8Z8)8J8Z)8Z8J8Z8)8J8Z)8Z8J8Z8)8J8Z7-H9)8J?Z>)8J?Z>)8J8Z8)8Z8J8J)8J8Z8)8Z8J8J)8J8Z8)8Z8J8J)8J8Z8)8Z8J8J)8J8Z8)8Z8J8J770",
  almanac: "o8o8u8o8q+8-8+m+8-8+m7m7m7m(g(m(g(m([,Y;Y(m(^([8Z8Y(m([,Y;Y(m([(Y(Y(Y8Z8Y(m([,Y;Y(m(^(a(m(g(m(g(m(g(m7yo"
  });
})();
