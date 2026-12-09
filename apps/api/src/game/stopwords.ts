// French function words (normalized). They get no semantic hints either way:
// as guesses they would paint every other function word ("la" → every "le"),
// as targets they would soak up hints meant for content words. Exact matches
// and inflections still reveal them.

export const STOPWORDS: ReadonlySet<string> = new Set(
    `
a ai aie aient aies ait as au aucun aucune aupres aussi autre autres aux avaient
avais avait avant avec avez aviez avions avoir avons ayant ayez ayons c ca car ce
ceci cela celle celles celui cependant certain certaine certaines certains ces cet
cette ceux chacun chacune chaque chez ci comme comment d dans de des desquelles
desquels deja depuis dont donc du duquel elle elles en encore entre es est et etaient
etais etait etant ete etes etiez etions etre eu eue eues eumes eurent eus eusse
eussent eut eux fait fois furent fus fut ici il ils j je jusqu jusque l la laquelle
le lequel les lesquelles lesquels leur leurs lors lorsque lui m ma mais me meme memes
mes moi moins mon n ne ni non nos notre nous on ont or ou par parce parmi pas peu
peut plus plusieurs pour pourquoi pres puis qu quand que quel quelle quelles quels
qui quoi s sa sans se selon sera serait ses si sien sienne soi soit sommes son sont
sous suis sur t ta tandis tant te tel telle telles tels tes toi ton tous tout toute
toutes tres tu un une unes uns vers via voici voila vos votre vous y
`
        .trim()
        .split(/\s+/),
);
