// Startsongs: gemeinfreie Lieder (Text und Melodie über 70 Jahre alt oder traditionell).
// Akkorde, Tabs und Übungen sind für OpenFret selbst geschrieben, nicht von Aufnahmen übernommen.
export interface BuiltinSong {
  id: string;
  level: number;
  tags: string[];
  text: string;
}

export const PD_SONGS: readonly BuiltinSong[] = [
  {
    id: "pd-stille-nacht",
    level: 1,
    tags: ["Weihnachten", "Deutsch"],
    text: `{title: Stille Nacht}
{artist: Joseph Mohr, Franz Xaver Gruber (1818)}
{key: C}
{time: 3/4}
{start_of_verse: Strophe 1}
[C]Stille Nacht, heilige Nacht!
[G]Alles schläft, [C]einsam wacht
[F]Nur das traute hoch[C]heilige Paar.
[F]Holder Knabe im [C]lockigen Haar,
[G]Schlaf in himmlischer [C]Ruh!
Schlaf in [G]himmlischer [C]Ruh!
{end_of_verse}

{start_of_verse: Strophe 2}
[C]Stille Nacht, heilige Nacht!
[G]Hirten erst [C]kundgemacht,
[F]Durch der Engel Hal[C]leluja
[F]Tönt es laut von [C]fern und nah:
[G]Christ, der Retter, ist [C]da!
Christ, der [G]Retter, ist [C]da!
{end_of_verse}

{start_of_verse: Strophe 3}
[C]Stille Nacht, heilige Nacht!
[G]Gottes Sohn, [C]o wie lacht
[F]Lieb aus deinem [C]göttlichen Mund,
[F]Da uns schlägt die [C]rettende Stund,
[G]Christ, in deiner Ge[C]burt!
Christ, in [G]deiner Ge[C]burt!
{end_of_verse}`,
  },

  {
    id: "pd-o-tannenbaum",
    level: 1,
    tags: ["Weihnachten", "Deutsch"],
    text: `{title: O Tannenbaum}
{artist: Ernst Anschütz (1824), Volksweise}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
O [G]Tannenbaum, o [D]Tannen[G]baum,
wie [G]treu sind [D7]deine [G]Blätter!
Du [G]grünst nicht nur zur [D]Sommerzeit,
nein [D7]auch im Winter, [G]wenn es schneit.
O [G]Tannenbaum, o [C]Tannen[G]baum,
wie [G]treu sind [D7]deine [G]Blätter!
{end_of_verse}

{start_of_verse: Strophe 2}
O [G]Tannenbaum, o [D]Tannen[G]baum,
du [G]kannst mir [D7]sehr ge[G]fallen!
Wie [G]oft hat nicht zur [D]Weihnachtszeit
ein [D7]Baum von dir mich [G]hoch erfreut!
O [G]Tannenbaum, o [C]Tannen[G]baum,
du [G]kannst mir [D7]sehr ge[G]fallen!
{end_of_verse}

{start_of_verse: Strophe 3}
O [G]Tannenbaum, o [D]Tannen[G]baum,
dein [G]Kleid will [D7]mich was [G]lehren:
Die [G]Hoffnung und Be[D]ständigkeit
gibt [D7]Trost und Kraft zu [G]jeder Zeit.
O [G]Tannenbaum, o [C]Tannen[G]baum,
dein [G]Kleid will [D7]mich was [G]lehren!
{end_of_verse}`,
  },

  {
    id: "pd-leise-rieselt",
    level: 1,
    tags: ["Weihnachten", "Deutsch"],
    text: `{title: Leise rieselt der Schnee}
{artist: Eduard Ebel (1895)}
{key: D}
{start_of_verse: Strophe 1}
[D]Leise rieselt der [A7]Schnee,
still und starr ruht der [D]See,
weihnachtlich [G]glänzet der [D]Wald:
Freue dich, [A7]Christkind kommt [D]bald!
{end_of_verse}

{start_of_verse: Strophe 2}
[D]In den Herzen ist's [A7]warm,
still schweigt Kummer und [D]Harm,
Sorge des [G]Lebens ver[D]hallt:
Freue dich, [A7]Christkind kommt [D]bald!
{end_of_verse}

{start_of_verse: Strophe 3}
[D]Bald ist heilige [A7]Nacht,
Chor der Engel er[D]wacht,
hört nur, wie [G]lieblich es [D]schallt:
Freue dich, [A7]Christkind kommt [D]bald!
{end_of_verse}`,
  },

  {
    id: "pd-jingle-bells",
    level: 2,
    tags: ["Weihnachten", "Englisch"],
    text: `{title: Jingle Bells}
{artist: James Lord Pierpont (1857)}
{key: G}
{start_of_verse: Strophe}
[G]Dashing through the snow
in a [C]one-horse open sleigh,
o'er the [D]fields we go,
[D7]laughing all the [G]way.
Bells on bob-tail ring,
making [C]spirits bright,
what [Am]fun it is to [D]ride and sing
a sleighing song to[G]night! [D7]
{end_of_verse}

{start_of_chorus}
[G]Jingle bells, jingle bells,
jingle all the way!
[C]Oh, what fun it [G]is to ride
in a [A7]one-horse open [D7]sleigh, hey!
[G]Jingle bells, jingle bells,
jingle all the way!
[C]Oh, what fun it [G]is to ride
in a [D7]one-horse open [G]sleigh!
{end_of_chorus}`,
  },

  {
    id: "pd-gedanken-frei",
    level: 1,
    tags: ["Deutsch", "Volkslied"],
    text: `{title: Die Gedanken sind frei}
{artist: Volkslied (um 1800)}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
Die Ge[G]danken sind [D]frei,
wer [D7]kann sie er[G]raten,
sie [G]fliehen vor[D]bei
wie [D7]nächtliche [G]Schatten.
Kein [C]Mensch kann sie [G]wissen,
kein [C]Jäger er[G]schießen
mit [C]Pulver und [G]Blei:
Die Ge[G]danken sind [D7]frei! [G]
{end_of_verse}

{start_of_verse: Strophe 2}
Ich [G]denke, was ich [D]will
und [D7]was mich be[G]glücket,
doch [G]alles in der [D]Still'
und [D7]wie es sich [G]schicket.
Mein [C]Wunsch und Be[G]gehren
kann [C]niemand ver[G]wehren,
es [C]bleibet da[G]bei:
Die Ge[G]danken sind [D7]frei! [G]
{end_of_verse}

{start_of_verse: Strophe 3}
Und [G]sperrt man mich [D]ein
im [D7]finsteren [G]Kerker,
das [G]alles sind [D]rein
ver[D7]gebliche [G]Werke;
denn [C]meine Ge[G]danken
zer[C]reißen die [G]Schranken
und [C]Mauern ent[G]zwei:
Die Ge[G]danken sind [D7]frei! [G]
{end_of_verse}`,
  },

  {
    id: "pd-kein-schoener-land",
    level: 1,
    tags: ["Deutsch", "Volkslied"],
    text: `{title: Kein schöner Land}
{artist: Anton Wilhelm von Zuccalmaglio (1840)}
{key: D}
{time: 3/4}
{start_of_verse: Strophe 1}
Kein [D]schöner Land in [A]dieser [D]Zeit,
als [D]hier das uns're [A]weit und [D]breit,
wo [G]wir uns [D]finden
wohl [A]unter [D]Linden
zur [A7]Abend[D]zeit.
{end_of_verse}

{start_of_verse: Strophe 2}
Da [D]haben wir so [A]manche [D]Stund
ge[D]sessen da in [A]froher [D]Rund
und [G]taten [D]singen;
die [A]Lieder [D]klingen
im [A7]Eichen[D]grund.
{end_of_verse}

{start_of_verse: Strophe 3}
Dass [D]wir uns hier in [A]diesem [D]Tal
noch [D]treffen so viel [A]hundert[D]mal,
Gott [G]mag es [D]schenken,
Gott [A]mag es [D]lenken,
er [A7]hat die [D]Gnad.
{end_of_verse}

{start_of_verse: Strophe 4}
Nun, [D]Brüder, eine [A]gute [D]Nacht,
der [D]Herr im hohen [A]Himmel [D]wacht;
in [G]seiner [D]Güten
uns [A]zu be[D]hüten
ist [A7]er be[D]dacht.
{end_of_verse}`,
  },

  {
    id: "pd-mond-aufgegangen",
    level: 2,
    tags: ["Deutsch", "Volkslied"],
    text: `{title: Der Mond ist aufgegangen}
{artist: Matthias Claudius (1779), J. A. P. Schulz (1790)}
{key: D}
{start_of_verse: Strophe 1}
Der [D]Mond ist [G]aufge[D]gangen,
die [G]goldnen [D]Sternlein [A]prangen
am [D]Himmel [G]hell und [A]klar;
der [D]Wald steht [G]schwarz und [D]schweiget,
und [G]aus den [D]Wiesen [A]steiget
der [D]weiße [G]Nebel [A7]wunder[D]bar.
{end_of_verse}

{start_of_verse: Strophe 2}
Wie [D]ist die [G]Welt so [D]stille
und [G]in der [D]Dämm'rung [A]Hülle
so [D]traulich [G]und so [A]hold!
Als [D]eine [G]stille [D]Kammer,
wo [G]ihr des [D]Tages [A]Jammer
ver[D]schlafen [G]und ver[A7]gessen [D]sollt.
{end_of_verse}

{start_of_verse: Strophe 3}
Seht [D]ihr den [G]Mond dort [D]stehen?
Er [G]ist nur [D]halb zu [A]sehen
und [D]ist doch [G]rund und [A]schön.
So [D]sind wohl [G]manche [D]Sachen,
die [G]wir ge[D]trost be[A]lachen,
weil [D]uns're [G]Augen [A7]sie nicht [D]sehn.
{end_of_verse}`,
  },

  {
    id: "pd-muss-i-denn",
    level: 2,
    tags: ["Deutsch", "Volkslied"],
    text: `{title: Muss i denn}
{artist: Heinrich Wagner (1824), Friedrich Silcher (1827)}
{key: G}
{start_of_verse: Strophe 1}
[G]Muss i denn, muss i denn
zum [D7]Städtele hinaus,
Städtele hinaus,
und [D7]du, mein Schatz, bleibst [G]hier?
Wenn i komm, wenn i komm,
wenn i [C]wieder, wieder komm,
wieder, wieder komm,
kehr i [G]ein, mein [D7]Schatz, bei [G]dir.
Kann i [D7]gleich net allweil bei dir [G]sein,
han i [D7]doch mei Freud an [G]dir;
wenn i komm, wenn i komm,
wenn i [C]wieder, wieder komm,
wieder, wieder komm,
kehr i [G]ein, mein [D7]Schatz, bei [G]dir.
{end_of_verse}`,
  },

  {
    id: "pd-bruennlein",
    level: 1,
    tags: ["Deutsch", "Volkslied"],
    text: `{title: Wenn alle Brünnlein fließen}
{artist: Volkslied}
{key: D}
{start_of_verse: Strophe 1}
Wenn [D]alle Brünnlein [A7]fließen,
so muss man [D]trinken;
wenn ich mein Schatz nicht [G]rufen darf,
tu [A7]ich ihm [D]winken.
Wenn ich mein Schatz nicht [G]rufen darf,
ju [D]ja, rufen [A7]darf,
tu [A7]ich ihm [D]winken.
{end_of_verse}

{start_of_verse: Strophe 2}
Ja, [D]winken mit den [A7]Äugelein
und treten auf den [D]Fuß;
's ist eine in der [G]Stube drin,
die [A7]meine werden [D]muss.
's ist eine in der [G]Stube drin,
ju [D]ja, Stube [A7]drin,
die [A7]meine werden [D]muss.
{end_of_verse}`,
  },

  {
    id: "pd-bunt-waelder",
    level: 1,
    tags: ["Deutsch", "Volkslied"],
    text: `{title: Bunt sind schon die Wälder}
{artist: J. G. von Salis-Seewis (1782), J. F. Reichardt (1799)}
{key: G}
{start_of_verse: Strophe 1}
[G]Bunt sind schon die [D]Wälder,
[D7]gelb die Stoppel[G]felder,
und der [C]Herbst be[D7]ginnt.
[G]Rote Blätter [D]fallen,
[D7]graue Nebel [G]wallen,
kühler [C]weht der [D7]Wind. [G]
{end_of_verse}

{start_of_verse: Strophe 2}
[G]Wie die volle [D]Traube
[D7]aus dem Reben[G]laube
purpur[C]farbig [D7]strahlt!
[G]Am Geländer [D]reifen
[D7]Pfirsiche, mit [G]Streifen
rot und [C]weiß be[D7]malt. [G]
{end_of_verse}`,
  },

  {
    id: "pd-scarborough",
    level: 2,
    tags: ["Englisch", "Folk"],
    text: `{title: Scarborough Fair}
{artist: Traditional}
{key: Em}
{time: 3/4}
{start_of_verse: Strophe 1}
[Em]Are you going to [D]Scarborough [Em]Fair?
[G]Parsley, [Em]sage, rose[A]mary and [Em]thyme.
Re[Em]member [G]me to one who lives [D]there,
[Em]She once was a [D]true love of [Em]mine.
{end_of_verse}

{start_of_verse: Strophe 2}
[Em]Tell her to make me a [D]cambric [Em]shirt,
[G]Parsley, [Em]sage, rose[A]mary and [Em]thyme,
With[Em]out no [G]seams nor needle[D]work,
[Em]Then she'll be a [D]true love of [Em]mine.
{end_of_verse}

{start_of_verse: Strophe 3}
[Em]Tell her to find me an [D]acre of [Em]land,
[G]Parsley, [Em]sage, rose[A]mary and [Em]thyme,
Be[Em]tween the [G]salt water and the sea [D]strand,
[Em]Then she'll be a [D]true love of [Em]mine.
{end_of_verse}`,
  },

  {
    id: "pd-whiskey-jar",
    level: 2,
    tags: ["Englisch", "Folk", "Irisch"],
    text: `{title: Whiskey in the Jar}
{artist: Traditional (Irland)}
{key: G}
{start_of_verse: Strophe 1}
As [G]I was going over the [Em]far famed Kerry mountains,
I [C]met with Captain Farrell and his [G]money he was counting.
I [G]first produced my pistol and I [Em]then produced my rapier,
Saying [C]"Stand and deliver, for you [G]are a bold deceiver!"
{end_of_verse}

{start_of_chorus}
[D]Musha ring dumma do damma da,
[G]whack for the daddy-o,
[C]whack for the daddy-o,
there's [G]whiskey [D]in the [G]jar.
{end_of_chorus}

{start_of_verse: Strophe 2}
I [G]counted out his money and it [Em]made a pretty penny,
I [C]put it in my pocket and I [G]took it home to Jenny.
She [G]sighed and she swore that she [Em]never would deceive me,
But the [C]devil take the women, for they [G]never can be easy.
{end_of_verse}

{chorus}`,
  },

  {
    id: "pd-wild-rover",
    level: 1,
    tags: ["Englisch", "Folk", "Irisch"],
    text: `{title: The Wild Rover}
{artist: Traditional}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
I've [G]been a wild rover for [C]many a [G]year,
and I've [G]spent all my [D]money on [D7]whiskey and [G]beer.
But [G]now I'm returning with [C]gold in great [G]store,
and I [G]never will [D]play the wild [D7]rover no [G]more.
{end_of_verse}

{start_of_chorus}
And it's [D]no, nay, never,
[G]no nay never no [C]more,
will I [G]play the wild [C]rover,
no [D]never, no [G]more.
{end_of_chorus}

{start_of_verse: Strophe 2}
I [G]went to an alehouse I [C]used to fre[G]quent,
and I [G]told the land[D]lady my [D7]money was [G]spent.
I [G]asked her for credit, she [C]answered me [G]"Nay,
such a [G]custom as [D]yours I could [D7]have any [G]day."
{end_of_verse}

{chorus}`,
  },

  {
    id: "pd-drunken-sailor",
    level: 1,
    tags: ["Englisch", "Shanty"],
    text: `{title: Drunken Sailor}
{artist: Traditional (Shanty)}
{key: Dm}
{start_of_verse: Strophe 1}
[Dm]What shall we do with a drunken sailor,
[C]what shall we do with a drunken sailor,
[Dm]what shall we do with a drunken sailor,
[C]early in the [Dm]morning?
{end_of_verse}

{start_of_chorus}
[Dm]Way hay and up she rises,
[C]way hay and up she rises,
[Dm]way hay and up she rises,
[C]early in the [Dm]morning!
{end_of_chorus}

{start_of_verse: Strophe 2}
[Dm]Put him in the longboat till he's sober,
[C]put him in the longboat till he's sober,
[Dm]put him in the longboat till he's sober,
[C]early in the [Dm]morning!
{end_of_verse}

{chorus}

{start_of_verse: Strophe 3}
[Dm]Shave his belly with a rusty razor,
[C]shave his belly with a rusty razor,
[Dm]shave his belly with a rusty razor,
[C]early in the [Dm]morning!
{end_of_verse}

{chorus}`,
  },

  {
    id: "pd-molly-malone",
    level: 2,
    tags: ["Englisch", "Folk", "Irisch"],
    text: `{title: Molly Malone}
{artist: James Yorkston (1883)}
{key: C}
{time: 3/4}
{start_of_verse: Strophe 1}
In [C]Dublin's fair [Am]city, where the [Dm]girls are so [G7]pretty,
I [C]first set my [Am]eyes on sweet [D7]Molly Ma[G7]lone,
As she [C]wheeled her wheel[Am]barrow through [Dm]streets broad and [G7]narrow,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_verse}

{start_of_chorus}
A[C]live, alive, [Am]oh, a[Dm]live, alive, [G7]oh,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_chorus}

{start_of_verse: Strophe 2}
She [C]was a fish[Am]monger, and [Dm]sure 'twas no [G7]wonder,
For [C]so were her [Am]father and [D7]mother be[G7]fore,
And they [C]each wheeled their [Am]barrow through [Dm]streets broad and [G7]narrow,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_verse}

{chorus}

{start_of_verse: Strophe 3}
She [C]died of a [Am]fever, and [Dm]no one could [G7]save her,
And [C]that was the [Am]end of sweet [D7]Molly Ma[G7]lone.
Now her [C]ghost wheels her [Am]barrow through [Dm]streets broad and [G7]narrow,
Crying [C]"Cockles and [Am]mussels, a[G7]live, alive, [C]oh!"
{end_of_verse}

{chorus}`,
  },

  {
    id: "pd-amazing-grace",
    level: 1,
    tags: ["Englisch", "Gospel"],
    text: `{title: Amazing Grace}
{artist: John Newton (1779)}
{key: G}
{time: 3/4}
{start_of_verse: Strophe 1}
A[G]mazing [G7]grace! How [C]sweet the [G]sound
that [G]saved a [Em]wretch like [D]me!
I [G]once was [G7]lost, but [C]now am [G]found;
was [Em]blind, but [D]now I [G]see.
{end_of_verse}

{start_of_verse: Strophe 2}
'Twas [G]grace that [G7]taught my [C]heart to [G]fear,
and [G]grace my [Em]fears re[D]lieved;
how [G]precious [G7]did that [C]grace ap[G]pear
the [Em]hour I [D]first be[G]lieved.
{end_of_verse}

{start_of_verse: Strophe 3}
Through [G]many [G7]dangers, [C]toils and [G]snares,
I [G]have al[Em]ready [D]come;
'tis [G]grace hath [G7]brought me [C]safe thus [G]far,
and [Em]grace will [D]lead me [G]home.
{end_of_verse}

{start_of_verse: Strophe 4}
When [G]we've been [G7]there ten [C]thousand [G]years,
bright [G]shining [Em]as the [D]sun,
we've [G]no less [G7]days to [C]sing God's [G]praise
than [Em]when we'd [D]first be[G]gun.
{end_of_verse}`,
  },

  {
    id: "pd-saints",
    level: 1,
    tags: ["Englisch", "Gospel"],
    text: `{title: When the Saints Go Marching In}
{artist: Traditional (Spiritual)}
{key: G}
{start_of_chorus}
Oh when the [G]saints go marching in,
oh when the saints go marching [D7]in,
Lord, how I [G]want to [G7]be in that [C]number,
when the [G]saints go [D7]marching [G]in.
{end_of_chorus}

{start_of_verse: Strophe 1}
Oh when the [G]sun refuse to shine,
oh when the sun refuse to [D7]shine,
Lord, how I [G]want to [G7]be in that [C]number,
when the [G]sun re[D7]fuse to [G]shine.
{end_of_verse}

{start_of_verse: Strophe 2}
Oh when the [G]trumpet sounds its call,
oh when the trumpet sounds its [D7]call,
Lord, how I [G]want to [G7]be in that [C]number,
when the [G]trumpet [D7]sounds its [G]call.
{end_of_verse}

{chorus}`,
  },

  {
    id: "pd-swing-low",
    level: 1,
    tags: ["Englisch", "Gospel"],
    text: `{title: Swing Low, Sweet Chariot}
{artist: Traditional (Spiritual)}
{key: D}
{start_of_chorus}
[D]Swing low, sweet [G]chari[D]ot,
comin' for to carry me [A7]home,
[D]swing low, sweet [G]chari[D]ot,
comin' for to [A7]carry me [D]home.
{end_of_chorus}

{start_of_verse: Strophe 1}
I [D]looked over Jordan, and [G]what did I [D]see,
comin' for to carry me [A7]home?
A [D]band of angels [G]comin' after [D]me,
comin' for to [A7]carry me [D]home.
{end_of_verse}

{chorus}

{start_of_verse: Strophe 2}
If [D]you get there be[G]fore I [D]do,
comin' for to carry me [A7]home,
tell [D]all my friends I'm [G]comin' [D]too,
comin' for to [A7]carry me [D]home.
{end_of_verse}

{chorus}`,
  },

  {
    id: "pd-oh-susanna",
    level: 1,
    tags: ["Englisch", "Folk"],
    text: `{title: Oh! Susanna}
{artist: Stephen Foster (1848)}
{key: C}
{start_of_verse: Strophe}
It [C]rained all night the day I left,
the [G7]weather it was dry,
the [C]sun so hot I froze to death,
Su[G7]sanna, don't you [C]cry.
{end_of_verse}

{start_of_chorus}
[F]Oh! Su[C]sanna, oh [G7]don't you cry for me,
for I [C]come from Alabama with my [G7]banjo on my [C]knee.
{end_of_chorus}`,
  },

  {
    id: "pd-red-river",
    level: 1,
    tags: ["Englisch", "Folk"],
    text: `{title: Red River Valley}
{artist: Traditional}
{key: G}
{start_of_verse: Strophe 1}
From this [G]valley they say you are [D7]going,
we will [G]miss your bright eyes and sweet [D]smile,
for they [G]say you are taking the [C]sunshine
that has [D7]brightened our pathway a [G]while.
{end_of_verse}

{start_of_chorus}
Come and [G]sit by my side if you [D7]love me,
do not [G]hasten to bid me a[D]dieu,
but re[G]member the Red River [C]Valley,
and the [D7]one who has loved you so [G]true.
{end_of_chorus}`,
  },

  {
    id: "pd-shenandoah",
    level: 2,
    tags: ["Englisch", "Folk"],
    text: `{title: Shenandoah}
{artist: Traditional}
{key: D}
{start_of_verse: Strophe 1}
Oh [D]Shenan[G]doah, I [D]long to see you,
a[Bm]way, you [G]rolling [D]river.
Oh [D]Shenan[G]doah, I [D]long to see you,
a[Bm]way, I'm [A]bound a[D]way,
'cross the [G]wide Mis[A7]sou[D]ri.
{end_of_verse}

{start_of_verse: Strophe 2}
Oh [D]Shenan[G]doah, I [D]love your daughter,
a[Bm]way, you [G]rolling [D]river.
For [D]her I'd [G]cross your [D]roaming waters,
a[Bm]way, I'm [A]bound a[D]way,
'cross the [G]wide Mis[A7]sou[D]ri.
{end_of_verse}`,
  },

  {
    id: "pd-danny-boy",
    level: 3,
    tags: ["Englisch", "Irisch"],
    text: `{title: Danny Boy}
{artist: Frederic Weatherly (1913), Londonderry Air}
{key: C}
{start_of_verse}
Oh [C]Danny [C7]boy, the [F]pipes, the pipes are [C]calling,
from glen to [Am]glen, and [F]down the mountain [G]side.
The [C]summer's [C7]gone, and [F]all the roses [C]falling,
it's [C]you, it's [Am]you must [G7]go and I must [C]bide.
But come ye [F]back when [G]summer's in the [C]meadow,
or [Am]when the [F]valley's hushed and [G]white with snow,
it's [C]I'll be [C7]here in [F]sunshine or in [C]shadow,
oh Danny [Am]boy, oh [F]Danny boy, I [G7]love you [C]so!
{end_of_verse}`,
  },

  {
    id: "pd-greensleeves",
    level: 2,
    tags: ["Englisch", "Folk"],
    text: `{title: Greensleeves}
{artist: Traditional (16. Jahrhundert)}
{key: Am}
{time: 3/4}
{start_of_verse}
A[Am]las, my [G]love, you [Am]do me [E]wrong
to [Am]cast me [G]off dis[Am]court[E]eously,
for [Am]I have [G]loved you [Am]well and [E]long,
de[Am]lighting [E]in your [Am]company.
{end_of_verse}

{start_of_chorus}
[C]Greensleeves was [G]all my joy,
[Am]Greensleeves was [E]my delight,
[C]Greensleeves was my [G]heart of gold,
and [Am]who but my [E]lady [Am]Greensleeves.
{end_of_chorus}`,
  },

  {
    id: "pd-auld-lang-syne",
    level: 1,
    tags: ["Englisch", "Folk"],
    text: `{title: Auld Lang Syne}
{artist: Robert Burns (1788)}
{key: G}
{start_of_verse}
Should [G]auld ac[D7]quaintance be for[G]got,
and [G7]never [C]brought to mind?
Should [G]auld ac[D7]quaintance be for[G]got,
and [Em]auld [C]lang [D7]syne? [G]
{end_of_verse}

{start_of_chorus}
For [G]auld [D7]lang syne, my [G]dear,
for [G7]auld [C]lang syne,
we'll [G]take a [D7]cup o' kindness [G]yet,
for [Em]auld [C]lang [D7]syne. [G]
{end_of_chorus}`,
  },

  {
    id: "pd-happy-birthday",
    level: 1,
    tags: ["Englisch", "Anlass"],
    text: `{title: Happy Birthday}
{artist: Mildred und Patty Hill (1893)}
{key: G}
{time: 3/4}
{start_of_verse}
Happy [G]birthday to [D7]you,
happy birthday to [G]you,
happy [G7]birthday, dear [C]Name,
happy [G]birthday [D7]to [G]you!
{end_of_verse}`,
  },

  {
    id: "pd-ode-freude-tab",
    level: 1,
    tags: ["Tab", "Melodie", "Klassik"],
    text: `{title: Ode an die Freude}
{artist: Ludwig van Beethoven (1824), Melodie}
{key: C}
{comment: Melodie auf den zwei hohen Saiten. Ein Strich zwischen | ist ein Viertel.}
{start_of_tab: Gitarre}
e|-0-0-1-3-|-3-1-0---|---------0-|-0-------|
B|---------|-------3-|-1-1-3-----|-----3-3-|

e|-0-0-1-3-|-3-1-0---|---------0-|---------|
B|---------|-------3-|-1-1-3-----|-3---1-1-|
{end_of_tab}

{start_of_tab: Ukulele}
A|---------|---------|---------|---------|
E|-0-0-1-3-|-3-1-0---|-------0-|-0-------|
C|---------|-------2-|-0-0-2---|-----2-2-|
G|---------|---------|---------|---------|

A|---------|---------|---------|---------|
E|-0-0-1-3-|-3-1-0---|-------0-|---------|
C|---------|-------2-|-0-0-2---|-2---0-0-|
G|---------|---------|---------|---------|
{end_of_tab}`,
  },

  {
    id: "pd-fuer-elise-tab",
    level: 2,
    tags: ["Tab", "Melodie", "Klassik"],
    text: `{title: Für Elise (Anfang, vereinfacht)}
{artist: Ludwig van Beethoven (1810)}
{key: Am}
{comment: Eine Oktave tiefer als im Original, damit es in der ersten Lage bleibt.}
{start_of_tab: Gitarre}
e|-0-----0-----0---------------|-----------------|---------------|
B|---4-----4-----0-3-1---------|-------------0---|-----------0-1-|
G|---------------------2-------|---------2-------|-------1-------|
D|-----------------------------|-------2---------|-----2---------|
A|-----------------------------|-0-3-------------|---------------|
E|-----------------------------|-----------------|-0-------------|

e|-0-----0-----0---------------|---------------|
B|---4-----4-----0-3-1---------|---------------|
G|---------------------2-------|---------2-----|
D|-----------------------------|-------2-------|
A|-----------------------------|-0-3-----------|
E|-----------------------------|---------------|
{end_of_tab}`,
  },

  {
    id: "of-arpeggio-uebung",
    level: 1,
    tags: ["Tab", "Übung"],
    text: `{title: Arpeggio-Übung Am, C, D, F}
{artist: OpenFret Übung}
{key: Am}
{time: 6/8}
{comment: Jeden Akkord greifen, dann die Saiten einzeln anschlagen. Langsam anfangen, Metronom auf 60.}
{start_of_tab}
   Am            C             D             F
e|-------0-----|-------0-----|-------2-----|-------1-----|
B|-----1---1---|-----1---1---|-----3---3---|-----1---1---|
G|---2-------2-|---0-------0-|---2-------2-|---2-------2-|
D|-------------|-------------|-0-----------|-3-----------|
A|-0-----------|-3-----------|-------------|-------------|
E|-------------|-------------|-------------|-------------|
{end_of_tab}

{start_of_tab: Ukulele}
   Am            C             D             F
A|-------0-----|-------3-----|-------0-----|-------0-----|
E|-----0---0---|-----0---0---|-----2---2---|-----1---1---|
C|---0-------0-|---0-------0-|---2-------2-|---0-------0-|
G|-2-----------|-0-----------|-2-----------|-2-----------|
{end_of_tab}`,
  },
];
