// Catalogue des alcools. Une ligne = nom ; degré ; mots de recherche en plus.
// Pour les cocktails : nom ; degré du mélange ; volume (cl) ; mots en plus.
// Les degrés sont ceux des versions les plus courantes : l'appli permet de les corriger à la saisie.
import { fold } from './logic.js';
import { T, dn, lang } from './i18n.js';

export const CATS = {
  beer: { label: T('Bières'), icon: '🍺', vols: [['Galopin', 12.5], ['Demi', 25], ['Canette / bouteille', 33], ['Pinte', 50], ['Bouteille', 75]] },
  cider: { label: T('Cidres et prémix'), icon: '🍏', vols: [['Bolée', 20], ['Canette / bouteille', 33], ['Pinte', 50]] },
  wine: { label: T('Vins'), icon: '🍷', vols: [['Petit verre', 10], ['Verre', 12.5], ['Grand verre', 18], ['Pichet', 50], ['Bouteille', 75]] },
  bubbly: { label: T('Bulles'), icon: '🥂', vols: [['Flûte', 12.5], ['Verre généreux', 15], ['Bouteille', 75]] },
  aperitif: { label: T('Apéritifs'), icon: '🍸', vols: [['Petit verre', 5], ['Verre', 7], ['Grand verre', 10]] },
  anise: { label: T('Anisés'), icon: '🌿', vols: [['Dose', 2], ['Double', 4]] },
  spirit: { label: T('Alcools forts'), icon: '🥃', vols: [['Shot', 3], ['Verre', 4], ['Double', 6]] },
  liqueur: { label: T('Liqueurs'), icon: '🍒', vols: [['Shot', 3], ['Verre', 4], ['Grand verre', 6]] },
  cocktail: { label: T('Cocktails'), icon: '🍹' },
  zero: { label: T('Sans alcool'), icon: '💧', vols: [['Verre', 25], ['Canette', 33], ['Pinte', 50]] },
};

const RAW = {
beer: `Bière blonde;5;lager pils
Bière blanche;5;wheat weizen
Bière ambrée;6;amber
Bière brune;6.5;dark
Bière rouge aux fruits;5;cerise framboise
IPA;6;india pale ale
Session IPA;4.5
Double IPA;8;dipa imperial ipa
NEIPA;6.5;hazy new england
Pale Ale;5.2;apa
Stout;5;porter
Imperial Stout;10
Bière triple;8.5;tripel
Bière quadruple;10;quadrupel
Saison;6;farmhouse
Sour / Gose;4.5;berliner acide
Lambic / Gueuze;5.5;geuze
Barley Wine;10
Radler / Panaché;2;shandy citron
1664;5.5;kronenbourg seize
1664 Blanc;5;kronenbourg
Kronenbourg;4.2;kro
Heineken;5
Heineken Silver;4
Stella Artois;5
Carlsberg;5
Carlsberg Elephant;7.5
Kanterbräu;4.2
Amstel;5
Affligem Blonde;6.7
Grimbergen Blonde;6.7
Grimbergen Ambrée;6.5
Grimbergen Rouge;6
Leffe Blonde;6.6
Leffe Brune;6.5
Leffe Ruby;5;rouge
Leffe Triple;8.5
Leffe Rituel;9
Pelforth Blonde;5.8
Pelforth Brune;6.5
Desperados;5.9;despe tequila
Corona;4.5
Sol;4.5
Dos Equis;4.2
Modelo Especial;4.4
Hoegaarden;4.9;blanche
Paulaner Hefe-Weissbier;5.5
Erdinger;5.3
Weihenstephaner Hefe;5.4
Franziskaner;5
Schneider Weisse;5.4
Guinness;4.2;stout
Guinness Foreign Extra;7.5
Kilkenny;4.3
Murphy's;4
La Chouffe;8
Mc Chouffe;8
Houblon Chouffe;9
Cherry Chouffe;8
Duvel;8.5
Duvel Tripel Hop;9.5
Delirium Tremens;8.5
Delirium Nocturnum;8.5
Delirium Red;8
Chimay Rouge;7
Chimay Triple;8;blanche
Chimay Bleue;9
Chimay Dorée;4.8
Orval;6.2
Westmalle Dubbel;7
Westmalle Tripel;9.5
Westvleteren 12;10.2
Rochefort 6;7.5
Rochefort 8;9.2
Rochefort 10;11.3
La Trappe Quadrupel;10
Tripel Karmeliet;8.4
Kwak;8.4
Cuvée des Trolls;7
Bush Ambrée;12;scaldis
Bush Blonde;10.5
Paix-Dieu;10;paix dieu
Gulden Draak;10.5
Kasteel Rouge;8
Kasteel Donker;11
Barbar;8;miel
St Bernardus Abt 12;10
Brugse Zot;6
Straffe Hendrik Tripel;9
Omer;8
Lupulus;8.5
Triple Moine;7.3
Jupiler;5.2
Maes;5.2
Vedett Extra Blond;5
Vedett Extra White;4.7
Blanche de Bruxelles;4.5
Blanche de Namur;4.5
Lindemans Kriek;3.5;cerise
Lindemans Pêcheresse;2.5;peche
Kriek Boon;4;cerise
Mort Subite Kriek;4;cerise
La Goudale;7.2
Jenlain Ambrée;7.5
Ch'ti Blonde;6.4;chti
3 Monts;8.5;trois monts
Belzebuth;8.5
Bière du Démon;12;demon
Amsterdam Maximator;11.6
Bavaria 8.6;7.9;huit six original
Bavaria 8.6 Gold;6.5;huit six
Bavaria 8.6 Extreme;10.5;huit six
Faxe 10;10
Brooklyn Lager;5.2
Punk IPA;5.4;brewdog
Goose Island IPA;5.9
Lagunitas IPA;6.2
Sierra Nevada Pale Ale;5.6
Peroni Nastro Azzurro;5
Birra Moretti;4.6
San Miguel;5
Estrella Damm;4.6
Estrella Galicia;5.5
Mahou Cinco Estrellas;5.5
Super Bock;5.2
Sagres;5
Asahi Super Dry;5
Kirin Ichiban;5
Sapporo;5
Tsingtao;4.7
Singha;5
Chang;5
Tiger;5
Bintang;4.7
Kingfisher;4.8
Red Stripe;4.7
Budweiser / Bud;5
Budweiser Budvar;5
Coors Light;4.2
Miller Genuine Draft;4.7
Foster's;4
Pilsner Urquell;4.4
Beck's;4.9
Warsteiner;4.8
Krombacher;4.8
Bitburger;4.8
Augustiner Helles;5.2
Spaten;5.2
Löwenbräu;5.2
Hofbräu Original;5.1
Bière de l'Oktoberfest;6;maerzen marzen
Efes;5
Pietra;6;corse chataigne
Colomba;5;corse blanche
Meteor;5
Fischer Tradition;6`,
cider: `Cidre doux;2.5
Cidre brut;4.5
Cidre fermier;5
Poiré;4
Somersby;4.5
Strongbow;5
Magners;4.5;bulmers
Kopparberg;4
Hard Seltzer;5
White Claw;5
Smirnoff Ice;4
Bacardi Breezer;4
Kombucha alcoolisé;4.5
Prémix en canette;5;vodka gin whisky cola`,
wine: `Vin rouge;13
Vin blanc;12.5
Vin rosé;12.5
Bordeaux rouge;13.5;medoc graves
Saint-Émilion;14
Bourgogne rouge;13
Beaujolais;12.5;nouveau brouilly morgon
Côtes-du-Rhône;14
Châteauneuf-du-Pape;14.5
Languedoc rouge;13.5;corbieres minervois
Saint-Nicolas-de-Bourgueil;12.5;chinon loire
Cahors;13.5
Madiran;14
Chianti;13
Barolo;14
Lambrusco;10;rouge petillant
Rioja;13.5
Primitivo;14;zinfandel
Malbec;14
Merlot;13.5
Cabernet sauvignon;13.5
Pinot noir;13
Syrah / Shiraz;13.5
Chardonnay;13
Sauvignon blanc;12.5
Riesling;12
Gewurztraminer;13.5
Pinot gris;13
Muscadet;12
Chablis;12.5
Sancerre;13
Meursault;13
Viognier;13.5
Entre-deux-Mers;12.5
Uby / Côtes de Gascogne;11.5;tariquet
Vinho verde;10.5
Côtes de Provence rosé;13
Rosé pamplemousse;8
Vin orange;12.5;nature
Sauternes;13.5;liquoreux
Monbazillac;13;liquoreux
Jurançon moelleux;12.5
Vendanges tardives;13
Vin jaune;14.5;jura
Vin de paille;15;jura
Retsina;12
Tokaji;11.5
Hydromel;13;miel chouchen
Vin chaud;9
Sangria;8`,
bubbly: `Champagne;12.5
Prosecco;11
Crémant;12;alsace loire bourgogne
Cava;11.5
Mousseux;11.5
Pétillant naturel;11;pet nat
Clairette de Die;7.5
Cerdon;7.5;bugey
Blanquette de Limoux;12
Asti Spumante;7.5
Moscato d'Asti;5.5`,
aperitif: `Porto rouge;20;tawny ruby
Porto blanc;19.5
Martini Bianco;14.4;vermouth
Martini Rosso;14.4;vermouth
Martini Rosato;14.4;vermouth
Martini Fiero;14.4;vermouth
Martini Extra Dry;18;vermouth
Noilly Prat;18;vermouth
Vermouth;16
Cinzano;15;vermouth
Lillet;17;blanc rose rouge
Campari;25
Aperol;11
Suze;15;gentiane
Salers;16;gentiane
Avèze;18;gentiane
Cynar;16.5;artichaut
Picon;18;amer
Byrrh;18
Dubonnet;14.8
Cap Corse;17;mattei
Ambassadeur;16
Guignolet;16;cerise
RinQuinQuin;15;peche
Muscat de Rivesaltes;15;beaumes de venise
Banyuls;16.5
Maury;16
Rivesaltes ambré;16
Pineau des Charentes;17
Floc de Gascogne;17
Pommeau;17
Macvin;17;jura
Madère;19
Marsala;18
Xérès Fino;15;sherry jerez
Xérès Oloroso;18;sherry jerez
Saké;15;nihonshu japon
Umeshu;12;prune japon
Soju;17;coree
Makgeolli;6;coree riz`,
anise: `Ricard;45;pastis
Pastis 51;45;cinquante et un
Pastis;45
Pernod;40
Casanis;45;pastis
Duval;45;pastis
Henri Bardouin;45;pastis
Berger;45;pastis
Ouzo;40;grec
Raki;45;turc
Arak;50;liban
Sambuca;38
Anisette;25;marie brizard
Absinthe;68;fee verte`,
spirit: `Vodka;40
Absolut;40;vodka
Smirnoff;37.5;vodka
Grey Goose;40;vodka
Belvedere;40;vodka
Cîroc;40;vodka
Beluga;40;vodka
Stolichnaya;40;vodka stoli
Poliakov;37.5;vodka
Eristoff;37.5;vodka
Sobieski;37.5;vodka
Zubrówka;37.5;vodka herbe bison
Gin;40
Gordon's;37.5;gin
Gordon's Pink;37.5;gin rose
Bombay Sapphire;40;gin
Tanqueray;43.1;gin
Tanqueray No. Ten;47.3;gin
Hendrick's;41.4;gin
Beefeater;40;gin
Citadelle;44;gin
Gin Mare;42.7
Roku;43;gin japon
Monkey 47;47;gin
Rhum blanc;40;rum
Rhum blanc agricole;50;rum martinique guadeloupe
Rhum ambré;40;rum
Rhum vieux;42;rum
Rhum arrangé;30;rum
Bacardi Carta Blanca;37.5;rhum rum
Havana Club 3 ans;40;rhum rum
Havana Club 7 ans;40;rhum rum
Captain Morgan Spiced;35;rhum rum
Kraken;40;rhum rum
Old Nick;40;rhum rum
Diplomático;40;rhum rum
Don Papa;40;rhum rum
Zacapa 23;40;rhum rum
Trois Rivières blanc;50;rhum agricole
Clément blanc;50;rhum agricole
Wray & Nephew;63;rhum overproof
Stroh 80;80;rhum
Cachaça;40;bresil
Whisky;40;scotch whiskey
Bourbon;40;whisky whiskey
Jack Daniel's;40;whisky whiskey
Jack Daniel's Honey;35;whisky miel
Jim Beam;40;bourbon whisky
Maker's Mark;45;bourbon whisky
Bulleit;45;bourbon whisky
Four Roses;40;bourbon whisky
Woodford Reserve;43.2;bourbon whisky
Wild Turkey 101;50.5;bourbon whisky
Johnnie Walker Red Label;40;whisky
Johnnie Walker Black Label;40;whisky
Chivas Regal 12;40;whisky
Ballantine's;40;whisky
Grant's;40;whisky
J&B;40;whisky jb
Famous Grouse;40;whisky
William Lawson's;40;whisky
Clan Campbell;40;whisky
Label 5;40;whisky
Monkey Shoulder;40;whisky
Glenfiddich 12;40;whisky
Glenlivet 12;40;whisky
Aberlour;40;whisky
Lagavulin 16;43;whisky tourbe
Laphroaig 10;40;whisky tourbe
Talisker 10;45.8;whisky
Ardbeg 10;46;whisky tourbe
Jameson;40;whisky irlandais
Bushmills;40;whisky irlandais
Tullamore Dew;40;whisky irlandais
Nikka From the Barrel;51.4;whisky japon
Hibiki;43;whisky japon
Yamazaki;43;whisky japon
Tequila;38
José Cuervo;38;tequila
Sierra;38;tequila
Olmeca;35;tequila
Don Julio;38;tequila
Patrón;40;tequila
Mezcal;42
Cognac;40
Hennessy;40;cognac
Rémy Martin;40;cognac
Martell;40;cognac
Courvoisier;40;cognac
Armagnac;40
Calvados;40;calva
Brandy;38
Metaxa;38;brandy grec
Grappa;40
Marc;45;bourgogne
Eau-de-vie de poire;45;williams
Eau-de-vie de mirabelle;45;prune quetsche
Kirsch;45;cerise
Schnaps;38
Genièvre;38;jenever
Aquavit;42;akvavit
Pisco;42
Slivovitz;45;prune
Palinka;45
Baijiu;52;chine
Alcool de riz;40`,
liqueur: `Baileys;17;irish cream whisky
Get 27;17.9;menthe
Get 31;24;menthe
Jägermeister;35;jager
Fireball;33;cannelle whisky
Vodka caramel;18
Vodka fruits rouges;20
Limoncello;28;citron
Amaretto;28;disaronno amande
Cointreau;40;orange triple sec
Grand Marnier;40;orange
Triple sec;35;orange
Curaçao bleu;25;blue orange
Malibu;18;coco rhum
Kahlúa;20;cafe
Tia Maria;20;cafe
Liqueur de café;20
Passoã;17;passion
Soho;20;litchi
Pisang Ambon;17;banane
Midori;20;melon
Manzana;20;pomme verte
Crème de cassis;15
Crème de mûre;15
Crème de pêche;15
Crème de cacao;24;chocolat
Chambord;16.5;framboise
St-Germain;20;sureau saint
Licor 43;31;cuarenta y tres
Southern Comfort;35
Drambuie;40;whisky miel
Bénédictine;40
Chartreuse verte;55
Chartreuse jaune;43
Génépi;40
Izarra;40;basque
Patxaran;25;basque prunelle
Fernet-Branca;39;amer
Averna;29;amaro
Montenegro;23;amaro
Frangelico;20;noisette
Galliano;42.3;vanille
Amarula;17
Sheridan's;15.5
Advocaat;17;oeuf
Pimm's;25
Mandarine Napoléon;38
Goldschläger;43.5;cannelle`,
cocktail: `Mojito;10;25;rhum menthe
Spritz / Aperol Spritz;8;20
Spritz Campari;11;20
Spritz St-Germain / Hugo;8;20;sureau
Spritz Limoncello;9;20
Gin tonic;8;25;gin to
Vodka Red Bull;8;25;vodka redbull energy
Vodka orange;8;25;screwdriver
Vodka pomme;8;25
Vodka cranberry;8;25
Whisky coca;8;25;jack coke cola
Cuba libre / Rhum coca;8;25;cola
Malibu ananas;4;25;coco
Moscow Mule;8;25;vodka gingembre
Dark 'n' Stormy;8;25;rhum gingembre
Jäger Bomb;9;16;jagerbomb
Pastis à l'eau;7.5;12;ricard
Margarita;22;12;tequila
Paloma;8;25;tequila pamplemousse
Tequila Sunrise;7;25
Tequila paf;19;6;boum boum
Cosmopolitan;20;12;vodka
Daiquiri;20;10;rhum
Daiquiri fraise;12;20;rhum
Piña colada;9;25;rhum coco
Caïpirinha;18;15;cachaca
Caïpiroska;18;15;vodka
Ti-punch;40;6;rhum
Punch / Planteur;12;20;rhum
Mai Tai;20;15;rhum
Zombie;20;25;rhum
Long Island Iced Tea;15;25
Sex on the Beach;9;25;vodka peche
Blue Lagoon;12;20;vodka curacao
Bloody Mary;8;25;vodka tomate
Espresso Martini;17;12;vodka cafe
Pornstar Martini;14;15;passion vodka
Dry Martini;30;8;gin vermouth
Negroni;25;9;gin campari
Americano;12;15;campari vermouth
Old Fashioned;32;8;bourbon
Manhattan;28;9;whisky
Whisky Sour;17;12;bourbon
Pisco Sour;17;12
Amaretto Sour;12;12
Mint Julep;25;10;bourbon menthe
Sazerac;35;7;cognac whisky
White Russian;22;12;vodka cafe
Black Russian;30;8;vodka cafe
Gin Fizz;8;20
Gin Basil Smash;20;12;basilic
Tom Collins;8;25;gin
French 75;13;15;gin champagne
Kir;12.5;12.5;cassis vin blanc
Kir royal;12.5;12.5;cassis champagne
Mimosa;6;15;champagne orange
Bellini;8;15;peche prosecco
Soupe champenoise;12;15
Soupe angevine;11;15
Picon bière;6;25
Monaco;4;25;grenadine biere
Irish coffee;8;20;whisky cafe
Grog;8;20;rhum
B-52;26;6;shooter
Kamikaze;25;5;shooter vodka`,
zero: `Eau;0;verre plate
Eau gazeuse;0;petillante perrier san pellegrino badoit
Soda;0;soft
Coca-Cola;0;coca pepsi soda soft
Coca zéro;0;light max soda soft
Limonade;0;sprite 7up soft
Orangina;0;fanta soda soft
Thé glacé;0;ice tea lipton soft
Sirop à l’eau;0;grenadine menthe diabolo soft
Tonic;0;schweppes soft
Ginger beer;0;gingembre soft
Boisson énergisante;0;red bull monster redbull soft
Jus de fruits;0;orange pomme ananas soft
Café;0;expresso
Thé;0;infusion tisane
Bière sans alcool 0,0;0;heineken tourtel
Bière désalcoolisée;0.5
Vin sans alcool;0.5
Cocktail sans alcool;0;virgin mojito mocktail`,
};

export const CATALOG = Object.entries(RAW).flatMap(([cat, txt]) => txt.split('\n').map(line => {
  const [name, abv, ...rest] = line.split(';');
  const vol = cat === 'cocktail' ? Number(rest.shift()) : null;
  const label = CATS[cat].label;
  return {
    cat, name, abv: Number(abv), icon: CATS[cat].icon,
    vols: vol ? [['Verre', vol], ['Grand verre', Math.round(vol * 1.5)]] : CATS[cat].vols,
    key: fold(name), extra: fold((rest[0] || '') + ' ' + label + ' ' + (lang === 'en' ? dn(name) : '')),
  };
}));

// Tous les mots tapés doivent être trouvés. Les noms qui commencent pareil passent devant.
export function search(q, { cat = null, only = null } = {}) {
  const query = fold(q), words = query.split(' ').filter(Boolean);
  return CATALOG
    .filter(d => (!cat || d.cat === cat) && (!only || only.includes(d.cat)))
    .map((d, i) => {
      const all = ' ' + d.key + ' ' + d.extra;
      if (!words.every(w => all.includes(' ' + w) || (w.length > 2 && d.key.includes(w)))) return null;
      const score = !words.length ? 0 : d.key === query ? 0 : d.key.startsWith(query) ? 1 : words.every(w => d.key.includes(w)) ? 2 : 3;
      return { d, score, i };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score || a.i - b.i)
    .map(x => x.d);
}
