// Safety filter for Krillion data: obviously unsafe words are never allowed in prompts, common answers, aliases or block-listed candidates.
// Family-safe, global-friendly: profanity, sexual terms, slurs, drugs, alcohol, tobacco, violence and weapons, hate and current politics.
// Slurs are stored rot13-encoded so this file does not spell them out. Add words freely; a false positive only costs one answer.
const rot13 = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 97 + 13) % 26 + 97));
const words = `
fuck fucker fucking motherfucker shit shitty bullshit bitch bitches cunt dick dicks cock cocks pussy pussies asshole assholes arse arsehole bastard damn goddamn crap piss pissed prick twat wanker bollocks douche douchebag jackass dumbass
sex sexy sexual sexting porn porno pornography nude nudes nudity naked erotic erotica fetish orgasm orgy genital genitals penis vagina vulva anus anal boob boobs tit tits titties nipple nipples dildo vibrator bdsm hentai stripper strippers striptease escort escorts prostitute prostitution whore slut sluts hooker pimp condom condoms tampon tampons horny cum semen sperm masturbate masturbation incest pedophile paedophile molest molester rapist rape raped raping lingerie thong playboy onlyfans hooters brothel
drug drugs cocaine heroin meth methamphetamine weed marijuana cannabis pot lsd ecstasy molly opium fentanyl crack overdose stoned bong vape vaping cigarette cigarettes cigar cigars tobacco nicotine smoking
alcohol alcoholic beer beers wine wines vodka whiskey whisky bourbon rum gin tequila brandy cognac liquor booze drunk drunken hangover cocktail cocktails martini margarita mojito champagne prosecco lager ale stout brewery pub
kill kills killer killers killing murder murdered murderer suicide suicidal gun guns rifle pistol shotgun firearm firearms ammo bullet bullets bomb bombs grenade terrorist terrorists terrorism massacre genocide shooting shooter stab stabbing gore torture hanging noose execution assassin assassinate lynching holocaust
nazi nazis hitler fascist fascism kkk jihad isis taliban swastika
trump biden obama clinton putin reagan nixon kremlin republican democrat republicans democrats gop liberal conservative abortion immigration socialist socialism communist communism election ballot senator congress parliament maga
slave slavery racist racism
`.split(/\s+/).filter(Boolean);
const slurs = `a-vtt-ref a-vtt-n a-vttn avttn snttbg snt snttbgf snttbgf encr-vp-xr-erj puttk puvax xvxr xvxrf fcvp fcvpf ergneq ergneqrq erg-neq gebbat gebbaf geniap gelabffbyrf genaal genaalf qlxr qlxrf znatb-yvxr jrgonpx jrgonpxf pnj-va punv-fgpx`.split(/\s+/).filter(Boolean);
const decoded = slurs.map(rot13).map(s => s.replace(/-/g, ''));
const strong = ['fuck', 'shit', 'nigg', 'whore', 'dildo'];   // unsafe even inside a longer word (no common innocent word contains them)
const set = new Set([...words, ...decoded.filter(w => w.length > 2)]);

// True when the text contains an unsafe word (whole word, singular or plural) or an unsafe stem anywhere.
export function unsafe(text) {
  const low = String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ');
  if (strong.some(w => low.includes(w))) return true;
  return low.split(' ').some(w => set.has(w) || set.has(w.replace(/s$/, '')) || set.has(w.replace(/es$/, '')));
}
export const SAFETY_WORDS = set.size;
