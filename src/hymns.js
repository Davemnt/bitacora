// Himnos (himnario en español, números 1–209): número;dirección en la Biblioteca;título.
// Sacado del índice de churchofjesuschrist.org/study/manual/hymns?lang=spa (diciembre de 2026).

const RAW = `
1;the-morning-breaks;Ya rompe el alba
2;the-spirit-of-god;El Espíritu de Dios
3;now-let-us-rejoice;Ya regocijemos
4;high-on-the-mountain-top;Bandera de Sión
5;redeemer-of-israel;Oh Dios de Israel
6;israel-israel-god-is-calling;Israel, Jesús os llama
7;go-ye-messengers-of-heaven;Id, vosotros mensajeros
8;what-was-witnessed-in-the-heavens;¿Qué es lo que vieron en las alturas?
9;an-angel-from-on-high;Un ángel del Señor
10;we-thank-thee-o-god-for-a-prophet;Te damos, Señor, nuestras gracias
11;come-listen-to-a-prophets-voice;Dios manda a profetas
12;we-ever-pray-for-thee;Pedimos hoy por ti
13;god-bless-our-prophet-dear;Bendice, Dios, a nuestro Profeta
14;joseph-smiths-first-prayer;La oración del Profeta
15;praise-to-the-man;Loor al Profeta
16;a-poor-wayfaring-man-of-grief;Un pobre forastero
17;come-come-ye-saints;¡Oh, está todo bien!
18;o-ye-mountains-high;Oh Sión, santuario de libertad
19;for-the-strength-of-the-hills;Por Tus dones loor cantamos
20;the-happy-day-at-last-has-come;Gozoso día llega ya
21;hail-to-the-brightness-of-zions-glad-morning;¡Salve, Sión! Es tu día ilustre
22;zion-stands-with-hills-surrounded;En las cumbres de los montes
23;beautiful-zion-built-above;Bella Sión
24;the-day-dawn-is-breaking;El alba ya rompe
25;lo-the-mighty-god-appearing;Jehová aparece en Su gloria
26;come-ye-children-of-the-lord;Hijos del Señor, venid
27;come-o-thou-king-of-kings;Oh Rey de reyes, ven
28;battle-hymn-of-the-republic;Himno de batalla de la República
29;come-thou-glorious-day-of-promise;Ven, oh día prometido
30;rejoice-the-lord-is-king;A Cristo Rey Jesús
31;all-creatures-of-our-god-and-king;Oh, creaciones del Señor
32;a-mighty-fortress-is-our-god;Baluarte firme es nuestro Dios
33;all-glory-laud-and-honor;Honor, loor y gloria
34;god-of-our-fathers-whose-almighty-hand;Oh, Santo Dios, omnipotente ser
35;god-of-our-fathers-known-of-old-woodbury;Haznos pensar en Ti, Señor
36;god-of-our-fathers-we-come-unto-thee;Padre bendito, venimos a Ti
37;glory-to-god-on-high;Glorias cantad a Dios
38;press-forward-saints;Santos, avanzad
39;guide-us-o-thou-great-jehovah-harrison;Jehová, sé nuestro guía
40;how-firm-a-foundation;Qué firmes cimientos
41;how-great-thou-art;¡Grande eres Tú!
42;the-lord-is-my-light;Jesús es mi luz
43;for-the-beauty-of-the-earth;Por la belleza terrenal
44;god-is-love;El sublime Creador
45;prayer-of-thanksgiving;Oración de gratitud
46;come-ye-thankful-people;Elevemos nuestros himnos
47;dearest-children-god-is-near-you;Caros niños, Dios os ama
48;lead-kindly-light;Divina Luz
49;i-need-thee-every-hour;Señor, te necesito
50;nearer-my-god-to-thee;Más cerca, Dios, de ti
51;jesus-savior-pilot-me;Guíame, oh Salvador
52;guide-me-to-thee;Guíame a Ti
53;jesus-lover-of-my-soul;¡Oh Jesús, mi gran amor!
54;master-the-tempest-is-raging;Paz, cálmense
55;god-speed-the-right;Dios da valor
56;the-lord-is-my-shepherd;Jehová mi Pastor es
57;our-saviors-love;El amor del Salvador
58;rock-of-ages;Roca de eternidad
59;behold-the-lamb-of-god;Mirad al Salvador
60;come-unto-jesus;Venid a Cristo
61;come-follow-me;Venid a Mí
62;take-courage-saints;No desmayéis, oh santos
63;though-deepening-trials;Aunque colmados de pesar
64;come-we-that-love-the-lord;Venid, los que a Dios amáis
65;unanswered-yet-the-prayer;¿Sin contestar?
66;how-gentle-gods-commands;Cuán dulce la ley de Dios
67;if-the-way-be-full-of-trial;Si la vía es penosa
68;when-faith-endures;La fe
69;where-can-i-turn-for-peace;¿Dónde hallo el solaz?
70;be-thou-humble;Sé humilde
71;more-holiness-give-me;Más santidad dame
72;i-believe-in-christ;Creo en Cristo
73;i-know-that-my-redeemer-lives;Yo sé que vive mi Señor
74;my-redeemer-lives;Vive mi Señor
75;testimony;Testimonio
76;jesus-the-very-thought-of-thee;Tan sólo con pensar en Ti
77;let-the-holy-spirit-guide;Deja que el Espíritu te enseñe
78;sweet-hour-of-prayer;Oh dulce, grata oración
79;prayer-is-the-souls-sincere-desire;La oración del alma es
80;secret-prayer;Secreta oración
81;did-you-think-to-pray;¿Pensaste orar?
82;father-in-heaven;Padre en los cielos
83;gently-raise-the-sacred-strain;Entonad sagrado son
84;sweet-is-the-work;Dulce Tu obra es, Señor
85;sweet-sabbath-day;El día santo del Señor
86;o-thou-kind-and-gracious-father;Nuestro bondadoso Padre
87;as-the-dew-from-heaven-distilling;Cual rocío, que destila
88;how-pleasing-it-is-to-work;Placentero nos es trabajar
89;god-be-with-you-till-we-meet-again;Para siempre Dios esté con Vos
90;lord-we-ask-thee-ere-we-part;Padre, antes de partir
91;sing-we-now-at-parting;Al partir cantemos
92;we-have-partaken-of-thy-love;Hemos sentido Tu amor
93;before-thee-lord-i-bow-my-head;A Ti, Señor
94;now-the-day-is-over;Ya termina el día
95;thy-spirit-lord-has-stirred-our-souls;El fuego del Espíritu
96;softly-now-the-light-of-day;El ocaso viene ya
97;lord-we-come-before-thee-now;Ante Ti, Señor, Tu grey
98;abide-with-me-tis-eventide;Conmigo quédate, Señor
99;abide-with-me;Acompáñame
100;lord-dismiss-us-with-thy-blessing;Dios, bendícenos
101;god-our-father-hear-us-pray;Dios, escúchanos orar
102;in-humility-our-savior;Hoy con humildad te pido
103;while-of-these-emblems-we-partake-saul;La Santa Cena
104;o-god-the-eternal-father;Oh Dios, Eterno Padre
105;jesus-of-nazareth-savior-and-king;Jesús de Nazaret
106;tis-sweet-to-sing-the-matchless-love-hancock;Cuán grato es cantar loor
107;o-lord-of-hosts;Pedimos Tu Espíritu
108;reverently-and-meekly-now;Mansos, reverentes hoy
109;well-sing-all-hail-to-jesus-name;Cantemos todos a Jesús
110;in-remembrance-of-thy-suffering;En memoria de Tu muerte
111;upon-the-cross-of-calvary;En el Calvario, en la cruz
112;god-loved-us-so-he-sent-his-son;El Padre tanto nos amó
113;again-we-meet-around-the-board;Ya nos juntamos otra vez
114;behold-the-great-redeemer-die;Cristo, el Redentor, murió
115;in-memory-of-the-crucified;Nos reunimos, Padre, hoy
116;how-great-the-wisdom-and-the-love;Jesús, en la corte celestial
117;he-died-the-great-redeemer-died;¡Murió! El Redentor murió
118;i-stand-all-amazed;Asombro me da
119;there-is-a-green-hill-far-away;En un lejano cerro fue
120;jesus-once-of-humble-birth;Tan humilde al nacer
121;he-is-risen;Himno de la Pascua de Resurrección
122;christ-the-lord-is-risen-today;Cristo ha resucitado
123;joy-to-the-world;¡Regocijad! Jesús nació
124;oh-come-all-ye-faithful;Venid, adoremos
125;away-in-a-manger;Jesús en pesebre
126;angels-we-have-heard-on-high;Cantan santos ángeles
127;silent-night;Noche de luz
128;it-came-upon-the-midnight-clear;A medianoche se oyó
129;o-little-town-of-bethlehem;Oh, pueblecito de Belén
130;hark-the-herald-angels-sing;Escuchad el son triunfal
131;with-wondering-awe;Asombro dio a los magos
132;the-first-noel;La primera Navidad
133;i-heard-the-bells-on-christmas-day;Campanas de Navidad
134;far-far-away-on-judeas-plains;En la Judea, en tierra de Dios
135;we-are-sowing;Hoy sembramos la semilla
136;for-all-the-saints;Todos los santos
137;because-i-have-been-given-much;Tú me has dado muchas bendiciones, Dios
138;lord-i-would-follow-thee;Señor, yo te seguiré
139;dear-to-the-heart-of-the-shepherd;Ama el Pastor las ovejas
140;praise-god-from-whom-all-blessings-flow;A Dios el Padre y a Jesús
141;have-i-done-any-good;¿En el mundo he hecho bien?
142;one-more-year-has-gone;Otro año ha pasado
143;the-joy-and-the-song;A Dios ofrecemos gozosa canción
144;we-are-marching-on-to-glory;A la gloria marcharemos
145;improve-the-shining-moments;La voz, ya, del eterno
146;there-is-sunshine-in-my-soul-today;Tengo gozo en mi alma hoy
147;catch-the-sunshine;Recojamos los destellos
148;you-can-make-the-pathway-bright;Si hay gozo en tu corazón
149;today-while-the-sun-shines;Trabajad con fervor
150;scatter-sunshine;Siembra gozo
151;let-us-oft-speak-kind-words;Oh, hablemos con tiernos acentos
152;angry-words-oh-let-them-never;No hablemos con enojo
153;hark-listen-to-the-trumpeters;Oíd el toque del clarín
154;do-what-is-right;Haz tú lo justo
155;choose-the-right;Haz el bien
156;jehovah-lord-of-heaven-and-earth;Señor del cielo, Jehová
157;count-your-blessings;Cuenta tus bendiciones
158;let-us-all-press-on;Trabajemos hoy en la obra
159;onward-christian-soldiers;Con valor marchemos
160;we-love-thy-house-o-god;Tu casa amamos, Dios
161;called-to-serve;Llamados a servir
162;we-are-all-enlisted;Somos los soldados
163;behold-a-royal-army;¡Mirad! Reales huestes
164;put-your-shoulder-to-the-wheel;Pon tu hombro a la lid
165;thy-holy-word;Tu palabra
166;true-to-the-faith;Firmes creced en la fe
167;carry-on;A vencer
168;hope-of-israel;Juventud de Israel
169;go-forth-with-faith;Al mundo ve a predicar
170;whos-on-the-lords-side;¿Quién sigue al Señor?
171;hark-all-ye-nations;La luz de la verdad
172;help-me-teach-with-inspiration;Cuando enseñe a Tus hijos
173;the-time-is-far-spent;El fin se acerca
174;how-wondrous-and-great;Qué maravillosas Tus obras
175;ill-go-where-you-want-me-to-go;A donde me mandes iré
176;oh-holy-words-of-truth-and-love;Palabras de amor
177;oh-say-what-is-truth;¿Qué es la verdad?
178;truth-reflects-upon-our-senses;Nuestra mente se refleja
179;the-iron-rod;La barra de hierro
180;as-i-search-the-holy-scriptures;Al leer las Escrituras
181;come-away-to-the-sunday-school;Cuando raya el nuevo dia
182;welcome-welcome-sabbath-morning;Bienvenido, día santo
183;holy-temples-on-mount-zion;Santos templos de Sión
184;rise-ye-saints-and-temples-enter;Id, oh santos, a los templos
185;the-glorious-gospel-light-has-shone;En los postreros días
186;turn-your-hearts;Volved vuestro corazón
187;o-my-father;Oh mi Padre
188;each-life-that-touches-ours-for-good;Quienes nos brindan su amor
189;o-love-that-glorifies-the-son;Oh Padre, llénanos de amor
190;beautiful-home;Hay un hogar eterno
191;god-moves-in-a-mysterious-way;Con maravillas obra Dios
192;lord-accept-our-true-devotion;¿Por qué somos?
193;home-can-be-a-heaven-on-earth;El hogar es como el cielo
194;love-at-home;Cuando hay amor
195;families-can-be-together-forever;Las familias pueden ser eternas
196;i-am-a-child-of-god;Soy un hijo de Dios
197;keep-the-commandments;Siempre obedece los mandamientos
198;teach-me-to-walk-in-the-light;Hazme andar en la luz
199;i-know-my-father-lives;Dios vive
200;the-light-divine;La luz de Dios
201;gods-daily-care;Dios cuida a sus hijos
202;in-our-lovely-deseret;En el pueblo de Sión
203;love-one-another;Amad a otros
204;children-of-our-heavenly-father;Hijos de nuestro Padre
205;as-sisters-in-zion-women;Sirvamos unidas (Mujeres)
206;come-all-ye-sons-of-god-men;Venid, los que tenéis de Dios el sacerdocio (Hombres)
207;ye-who-are-called-to-labor-men;Oh vos que sois llamados (Hombres)
208;brightly-beams-our-fathers-mercy-men;Brillan rayos de clemencia (Hombres)
209;ye-elders-of-israel-men;Oh élderes de Israel (Hombres)
`;

export const HYMNS = new Map(
  RAW.trim().split('\n').map((line) => {
    const [num, slug, title] = line.split(';');
    return [Number(num), { num: Number(num), slug, title }];
  }),
);

export const HYMN_BY_SLUG = new Map([...HYMNS.values()].map((h) => [h.slug, h]));

export const hymnUrl = (h) => `https://www.churchofjesuschrist.org/study/manual/hymns/${h.slug}?lang=spa`;
