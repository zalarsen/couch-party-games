'use strict';
/* LIVE ON AIR — humans perform the broadcast; phones operate the production desk. */
(() => {
  const $=id=>document.getElementById(id);
  // 27 stories. Each broadcast offers three the group has not seen yet this session.
  const stories=[
    {title:'THE MAYOR IS A GIRAFFE',deck:'After a surprise appointment, City Hall is adjusting the height of its doorframes.',scene:0,ticker:'A very tall public servant has promised a more elevated perspective.',lowers:['GIRAFFE SWORN IN AS CITY OFFICIAL','PUBLIC OFFICIAL REFUSES TO COMMENT ON LEAVES','CITY HALL ORDERS EXTENDED DOORFRAMES'],twists:['The giraffe has been put in charge of parking.','A witness claims the new mayor ate the minutes.','An emergency election is called by the local zoo.']},
    {title:'AN INFLATABLE DUCK BLOCKS THE RING ROAD',deck:'Commuters remain remarkably calm about the 40-foot rubber obstacle.',scene:1,ticker:'Transportation officials are advising commuters to quack responsibly.',lowers:['AN UNUSUAL TRAFFIC DELAY','COMMUTERS TOLD TO STAY AFLOAT','THE DUCK HAS RIGHT OF WAY'],twists:['The duck has requested diplomatic immunity.','Emergency crews report the duck is now charging tolls.','Officials confirm there are two more ducks.']},
    {title:'SCIENTISTS DECLARE THE MOON A POTATO',deck:'A new study overturns astronomy, agriculture, and every school textbook.',scene:2,ticker:'Scientists have not yet agreed on whether the moon should be baked.',lowers:['ONE SMALL STEP FOR ROOT VEGETABLES','NASA URGES CALM OVER SPACE POTATO','THE MOON MAY BE EDIBLE'],twists:['Several astronauts have brought sour cream.','A competing study says it is actually a yam.','The moon has released an official denial.']},
    {title:'PENGUINS DEMAND THEIR OWN PARADE ROUTE',deck:'Three extremely serious marchers have taken over the city calendar.',scene:3,ticker:'Officials are reminding residents not to feed the marching band.',lowers:['TINY MARCH, MAJOR DISRUPTION','PENGUINS REFUSE TO MARCH IN SINGLE FILE','PARADE ORGANIZERS IN HOT WATER'],twists:['The parade is expected to last until spring.','The penguins are seeking a marching permit for Antarctica.','One penguin has resigned over artistic differences.']},
    {title:'WEATHER SERVICE FORECASTS SOCK SHOWERS',deck:'Meteorologists are advising the public to carry matching pairs.',scene:4,ticker:'Scattered ankle socks expected with a chance of lost laundry.',lowers:['SOCK FRONT MOVES IN FROM THE WEST','RESIDENTS URGED TO BRING MATCHING PAIRS','LAUNDRY EMERGENCY REMAINS ACTIVE'],twists:['Forecasters are now tracking a category-four mitten.','A school has closed due to a buildup of wool.','The weather service admits it misplaced the other sock.']},
    {title:'PIGEON HOLDS UNAUTHORIZED PRESS CONFERENCE',deck:'The bird insists it has never stolen a single french fry.',scene:5,ticker:'The pigeons have repeatedly declined to answer questions about breadcrumbs.',lowers:['BIRD REFUSES TO TAKE QUESTIONS','PIGEON DECLARES INDEPENDENCE','PRESS CORPS DEMANDS MORE CRUMBS'],twists:['Reporters discovered the pigeon is running for office.','The bird was escorted away by another bird.','A second pigeon is challenging the statement.']},
    {title:'CITY HALL REPLACES PARKING METERS WITH DUCKS',deck:'The new system accepts breadcrumbs, compliments, and no cash.',scene:1,ticker:'Drivers are asked not to argue with the parking attendants.',lowers:['PARKING ENFORCEMENT GETS FEATHERY','DUCK PARKING PROGRAM BEGINS MONDAY','MUNICIPAL PLAN MAKES A SPLASH'],twists:['The ducks have formed a union overnight.','Meters are reportedly migrating south.','The city is considering installing larger breadcrumbs.']},
    {title:'MYSTERIOUS PIGEON CLAIMS TO OWN THE MOON',deck:'A televised statement offers very little supporting documentation.',scene:5,ticker:'Ownership documents were found written entirely in breadcrumbs.',lowers:['LUNAR PROPERTY DISPUTE ESCALATES','PIGEON FILES LAND CLAIM ON MOON','ASTRONAUTS SEEK LEGAL ADVICE'],twists:['The moon has counter-sued for damages.','Several other birds are claiming inheritance rights.','A potato expert has entered the dispute.']},
    {title:'THE NATIONAL SOCK RESERVE GOES MISSING',deck:'Leaders urge calm while officials search the nation’s dryers.',scene:4,ticker:'The central sock bank will hold a press conference after laundry day.',lowers:['NATIONAL SOCK RESERVE VANISHES','ECONOMISTS FEAR A PAIRING CRISIS','EMERGENCY LAUNDRY SUMMIT ANNOUNCED'],twists:['Evidence suggests the socks left voluntarily.','All remaining socks have been assigned bodyguards.','A penguin has offered to negotiate their return.']},
    {title:'TOWN COUNCIL VOTES TO RENAME TUESDAY',deck:'Starting next week, the second day of the workweek will be called Gary.',scene:0,ticker:'Calendar makers are being asked to remain calm.',lowers:['TUESDAY OFFICIALLY RETIRED','GARY WINS IN A LANDSLIDE','CALENDARS RECALLED NATIONWIDE'],twists:['Wednesday has filed a formal complaint.','Gary has requested a three-day weekend.','The deciding vote was cast by a cat.']},
    {title:'LIBRARY BOOK RETURNED 200 YEARS LATE',deck:'The late fee has been calculated at roughly one small island.',scene:0,ticker:'Librarians urge everyone else to check under their beds.',lowers:['RECORD-BREAKING LATE FEE','THE BOOK WAS STILL GOOD, SOURCES SAY','LIBRARY ACCEPTS PAYMENT IN ISLANDS'],twists:['The borrower has asked for a renewal.','The book now has a sequel nobody wrote.','A second, even later book has appeared.']},
    {title:'MAYOR ACCIDENTALLY DECLARES WAR ON FOG',deck:'Officials say the morning mist had it coming.',scene:0,ticker:'The fog has not responded to requests for comment.',lowers:['CITY VS. FOG: DAY ONE','FOG REFUSES TO LIFT','VISIBILITY REMAINS A CONCERN'],twists:['The fog has hired a lawyer.','A ceasefire was signed, but nobody could see it.','Experts say the fog appears to be winning.']},
    {title:'CITY BUS COMPLETES ITS ROUTE BACKWARDS',deck:'Passengers describe the journey as familiar, but in reverse.',scene:1,ticker:'The transit authority says the bus is finding itself.',lowers:['BUS GOES WRONG WAY, ARRIVES ON TIME','RIDERS ARRIVE BEFORE THEY LEFT','TRANSIT DENIES TIME TRAVEL'],twists:['The driver insists they were going forwards.','The bus has been nominated for an award.','Every other bus is now considering it.']},
    {title:'ROUNDABOUT DECLARED A TOURIST ATTRACTION',deck:'Some drivers have been circling it since Thursday.',scene:1,ticker:'A gift shop is opening in the inside lane.',lowers:['THE CIRCLE OF LIFE','DRIVERS UNABLE TO EXIT','SOUVENIR SALES SOAR'],twists:['A wedding is currently taking place in lane two.','The roundabout is now a square.','A driver has been elected roundabout mayor.']},
    {title:'SHOPPING CARTS STAGE A MASS ESCAPE',deck:'More than 300 carts were spotted rolling toward the coast.',scene:1,ticker:'Residents are asked to report any cart acting suspiciously.',lowers:['CARTS ON THE RUN','ONE WOBBLY WHEEL LEADS THE PACK','POLICE SET UP CART CHECKPOINTS'],twists:['The carts have reached the beach and appear happy.','One cart has come back with a souvenir.','The supermarket is offering a reward of one coin.']},
    {title:'ASTRONAUT LOCKED OUT OF THE SPACE STATION',deck:'The crew says they are looking for the spare key.',scene:2,ticker:'Mission control confirms the key was under the mat.',lowers:['HOUSTON, WE HAVE A DOORBELL','SPACE WALK RUNS LONG','CREW BLAMES THE CAT'],twists:['The astronaut has started a garden out there.','Engineers now say there was never a door.','A neighbor from Mars has offered a ladder.']},
    {title:'THE SUN ANNOUNCES A FOUR-DAY WORKWEEK',deck:'Fridays will be lit by a substitute star, still to be named.',scene:2,ticker:'Sunscreen sales are expected to dip on Fridays.',lowers:['SUN DEMANDS WORK-LIFE BALANCE','FRIDAYS NOW MOSTLY DIM','THE MOON OFFERS TO COVER SHIFTS'],twists:['The moon is also asking for a raise.','Several planets are planning a strike.','The substitute star turned out to be a flashlight.']},
    {title:'ALIENS LEAVE A ONE-STAR REVIEW OF EARTH',deck:'"Nice oceans, terrible parking," the review reads.',scene:2,ticker:'The planet has issued a polite reply.',lowers:['EARTH RATED ONE STAR','REVIEW CITES TOO MANY GEESE','TOURISM BOARD IN CRISIS TALKS'],twists:['The aliens have updated it to two stars.','A second review praises the snacks.','Earth has been asked to respond within 24 hours.']},
    {title:'PENGUIN ELECTED HEAD OF THE NEIGHBORHOOD ASSOCIATION',deck:'New rules require every lawn to be replaced with ice.',scene:3,ticker:'Residents report the meetings are very formal.',lowers:['NEW RULES: MORE ICE','DRESS CODE NOW TUXEDO ONLY','PENGUIN PROMISES COLDER STREETS'],twists:['The penguin has fined the sun.','Every pool has been converted into a slide.','A walrus is challenging the election result.']},
    {title:'MARCHING BAND CANNOT FIND THE END OF THE PARADE',deck:'They have been marching for nine hours and are now two towns over.',scene:3,ticker:'Snacks are being air-dropped along the route.',lowers:['BAND STILL MARCHING','TUBA PLAYER REPORTS NO REGRETS','PARADE CROSSES STATE LINE'],twists:['The band has picked up three more tubas.','A town ahead has started a counter-parade.','They have now marched into next week.']},
    {title:'CITY OPENS ITS FIRST PENGUIN CROSSING',deck:'Drivers must now wait for slow, dignified waddling.',scene:3,ticker:'Average crossing time: eleven minutes.',lowers:['PLEASE YIELD TO PENGUINS','WADDLE PERMIT APPROVED','TRAFFIC BACKS UP POLITELY'],twists:['The crossing is now penguins only.','A traffic officer has been seen waddling.','Ducks are demanding equal access.']},
    {title:'FORECAST CALLS FOR A LIGHT DRIZZLE OF SPAGHETTI',deck:'Residents are advised to carry forks and a light sauce.',scene:4,ticker:'Meatballs are expected by the weekend.',lowers:['PASTA STORM INCOMING','FORKS SELL OUT ACROSS TOWN','FORECASTER ADMITS SHE IS HUNGRY'],twists:['The drizzle has been upgraded to lasagna.','Parmesan warnings are in effect for the coast.','The clouds are now asking for bread.']},
    {title:'RAINBOW REFUSES TO LEAVE',deck:'The arc has hovered over the same parking lot for six days.',scene:4,ticker:'Reports of pots of gold are up 400 percent.',lowers:['RAINBOW OVERSTAYS WELCOME','COLORS STILL GOING STRONG','CITY CONSIDERS RAINBOW RENT'],twists:['A second rainbow has moved in next door.','The rainbow is now charging admission.','Scientists say one of the colors is missing.']},
    {title:'TOWN CANCELS WINTER',deck:'Officials say the season did not feel right this year.',scene:4,ticker:'Snowmen are being relocated to neighboring towns.',lowers:['WINTER POSTPONED INDEFINITELY','SNOWMEN SEEK ASYLUM','SCARF INDUSTRY IN FREEFALL'],twists:['Winter showed up anyway and is very upset.','Spring has been asked to cover two shifts.','A single snowflake has been arrested.']},
    {title:'PIGEON APPOINTED CITY SPOKESPERSON',deck:'Its first statement was mostly cooing and one firm head bob.',scene:5,ticker:'Translators are working through the night.',lowers:['COO-RDINATED MESSAGING','SPOKESBIRD DECLINES TO ELABORATE','STATEMENT INCLUDES ONE BREADCRUMB'],twists:['The pigeon has demanded its own podium.','A rival seagull spokesperson has been hired.','The statement was actually about statues.']},
    {title:'GOLDFISH FORGETS IT WON THE LOTTERY',deck:'Lawyers are reminding it every three seconds.',scene:5,ticker:'The fortune is estimated at four million flakes.',lowers:['FISH UNAWARE OF FORTUNE','WINNER REPEATEDLY SURPRISED','BOWL UPGRADE ANNOUNCED'],twists:['The goldfish has now won a second time.','A cat has offered financial advice.','The ticket was found inside a castle ornament.']},
    {title:'LOCAL CAT CLAIMS IT WAS FRAMED',deck:'The vase was on the edge, the cat insists, and basically asking for it.',scene:5,ticker:'Police say the cat has a long history with vases.',lowers:['CAT DENIES ALL CHARGES','VASE UNAVAILABLE FOR COMMENT','EVIDENCE FOUND UNDER THE SOFA'],twists:['The dog has been named as an accomplice.','A security camera shows the cat waving.','The cat is requesting a tuna-based settlement.']},
  ];
  const genericPrompts=[
    '"We can confirm the situation is under control."',
    '"Our reporter at the scene has a very different perspective."',
    '"Authorities have asked us not to speculate."',
    '"The economic implications are difficult to overstate."',
    '"For legal reasons, that is not our official position."',
    '"We go now to an expert who is equally confused."',
    '"This is a developing story, and we stand by all of it."',
    '"Please remain calm. Nobody else is."',
    '"You heard it here first. Unfortunately."',
    '"Sources close to the situation are also confused."',
    '"We reached out for comment and received a sandwich."',
    '"Let us take a moment to process that together."',
    '"Experts warn this could happen again, possibly tonight."',
    '"I am being told that is in fact real."',
    '"In fairness, nobody saw this coming. Except me."',
    '"We will have more on this after a short silence."',
    '"Back to you, me."',
    '"This changes everything. Or nothing. Probably everything."',
    '"I have been asked to read this exactly as written."',
    '"For viewers just joining us: we are so sorry."',
    '"Let me be absolutely clear about what I do not know."',
  ];
  const rescueLine='"This is a developing story, and we stand by all of it."';
  // Twists that fit any story, used once a story's own three are spent.
  const anyTwists=[
    'A goat has been spotted in the background of every shot.',
    'Our own weather team now says they were involved.',
    'The original source has turned out to be a parrot.',
    'The story has been optioned for a feature film.',
    'A local grandmother claims she predicted this in 1974.',
    'Officials have scheduled a press conference about the press conference.',
    'Several viewers have called in to say they are part of it.',
    'Our producer has just fainted. We are told it is unrelated.',
    'A rival network is reporting the exact opposite.',
    'Experts now agree it was probably a Tuesday thing.',
  ];
  const commercials=[
    ['THE CONCEPT OF TRUST','Now available in convenient family-size cans.'],
    ['PREMIUM AIR','Breathe like somebody who owns a yacht.'],
    ['ANOTHER MONDAY','This week, get one absolutely free.'],
    ['OFFICIAL PNN MUGS','Professionally filled with very little information.'],
    ['SPOON 2','Now with a second spoon.'],
    ['NAP INSURANCE','Because you deserve coverage while unconscious.'],
    ['DIGITAL WATER','Stream your hydration in 4K.'],
    ['THE MILD SALSA','For people who find mild salsa a bit much.'],
    ['ONE (1) BRICK','Every home deserves one.'],
    ['PNN PLUS','The same news, but louder.'],
  ];
  const roleLabels={anchor:'On-air talent',editor:'Story editor',graphics:'Graphics desk',director:'Control director',prompter:'Teleprompter'};
  const test=new URLSearchParams(location.search).get('test')==='1';
  const lengths=test?{prep:15,live:25,reveal:8}:{prep:50,live:110,reveal:20};
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const clean=v=>String(v).replace(/[<>&"']/g,'');
  const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;};
  const buzz=(id,p)=>{try{window.couchJoinstick?.haptic?.(id,p);}catch{}};
  let last=performance.now(),renderAt=0,players=[],actionAt=new Map(),soundContext,seen=new Set(),cpuAt=0;
  // Rotation: everyone takes a turn at the anchor desk over the season.
  let order=[];
  const anchorsPer=n=>n>=5?2:1;
  const seasonRounds=n=>n<=2?3:clamp(Math.ceil(n/anchorsPer(n)),3,5);
  function anchorIds(round,list=players){
    const present=order.filter(id=>list.some(p=>p.id===id));
    if(!present.length)return [];
    const a=Math.min(anchorsPer(present.length),present.length);
    return Array.from({length:a},(_,k)=>present[(round*a+k)%present.length]).filter((v,i,all)=>all.indexOf(v)===i);
  }
  function crewRoles(i,total){
    if(total===1)return ['editor','graphics','director','prompter'];
    if(total===2)return i===0?['editor','director']:['graphics','prompter'];
    if(total===3)return i===0?['editor','prompter']:i===1?['graphics']:['director'];
    return [['editor'],['graphics'],['director'],['prompter']][i%4];
  }
  function roster(){
    const known=new Set();
    const p=(window.couchJoinstick?.sample()||[]).filter(x=>!known.has(x.index)&&known.add(x.index)).sort((a,b)=>a.index-b.index);
    for(const x of p)if(!order.includes(x.index))order.push(x.index);
    const base=p.map((x,i)=>({id:x.index,name:window.couchJoinstick?.label(x.index)||'Phone '+(i+1)}));
    const anchors=anchorIds(state.round,base);
    const crew=base.filter(x=>!anchors.includes(x.id));
    return base.map(x=>({...x,roles:anchors.includes(x.id)?['anchor']:crewRoles(crew.indexOf(x),crew.length)}));
  }
  const makeState=()=>({phase:'lobby',round:0,rounds:3,time:lengths.prep,story:0,visual:0,lower:0,prompt:0,
    camera:'standard',breaking:0,commercial:0,ticker:'We take journalism very seriously. The world is under no obligation to do the same.',
    cues:[],actions:0,twists:0,twistOrder:[],wasBreaking:false,wasAd:false,anchorSaves:0,
    roundScore:0,total:0,votes:{},roundResults:[],cutCount:0,offered:[],prompts:[],ad:0,
    anchorsNow:[],anchorScores:{},producerCalls:{},names:{},history:[]});
  let state=makeState();
  const item=()=>stories[state.offered[state.story]]||stories[0];
  function deal(){
    let fresh=stories.map((_,i)=>i).filter(i=>!seen.has(i));
    if(fresh.length<3){seen.clear();fresh=stories.map((_,i)=>i);}
    state.offered=shuffle(fresh).slice(0,3);
    state.offered.forEach(i=>seen.add(i));
    state.prompts=shuffle(genericPrompts.map((_,i)=>i)).slice(0,6);
    state.story=0;state.visual=item().scene;state.lower=0;state.prompt=0;state.ticker=item().ticker;
    state.twistOrder=[...shuffle([...item().twists]),...shuffle([...anyTwists]).slice(0,4)];
    state.ad=Math.floor(Math.random()*commercials.length);
  }
  function log(msg){state.cues.unshift(msg);state.cues.length=Math.min(state.cues.length,6);state.ticker=msg;}
  function tone(kind){
    try{
      soundContext||=new (window.AudioContext||window.webkitAudioContext)();
      if(soundContext.state==='suspended')soundContext.resume();
      for(const [f,d] of (kind==='sting'?[[330,0],[493,.16],[660,.3]]:kind==='alert'?[[270,0],[390,.13]]:[[500,0]])){
        const o=soundContext.createOscillator(),g=soundContext.createGain();
        o.type='triangle';o.frequency.value=f;
        g.gain.setValueAtTime(.0001,soundContext.currentTime+d);
        g.gain.exponentialRampToValueAtTime(.023,soundContext.currentTime+d+.02);
        g.gain.exponentialRampToValueAtTime(.0001,soundContext.currentTime+d+.16);
        o.connect(g).connect(soundContext.destination);
        o.start(soundContext.currentTime+d);o.stop(soundContext.currentTime+d+.17);
      }
    }catch{}
  }
  function nameOf(id){return players.find(p=>p.id===id)?.name||state.names[id]||'Someone';}
  function begin(){
    state=makeState();state.phase='prep';
    state.rounds=seasonRounds(players.length);
    deal();
    actionAt.clear();$('start-overlay').hidden=true;$('final-overlay').hidden=true;$('reveal-overlay').hidden=true;
    players=roster();
    startRound();
    tone('sting');
  }
  function startRound(){
    state.anchorsNow=anchorIds(state.round);
    for(const p of players)state.names[p.id]=p.name;
    const who=state.anchorsNow.map(nameOf).join(' & ');
    log(who?'ANCHOR DESK: '+who+'. Producers, build the rundown on your phones.':'PRODUCERS: choose a story, headline graphics and a teleprompter line.');
    for(const id of state.anchorsNow)buzz(id,[80,60,80]);
  }
  function transition(){
    if(state.phase==='prep'){
      state.phase='live';state.time=lengths.live;
      state.ticker=item().ticker;
      log('WE ARE LIVE. Anchors: read the story aloud as though none of this is surprising.');
      for(const id of state.anchorsNow)buzz(id,[200,80,200]);
      tone('sting');
    }else if(state.phase==='live'){
      state.phase='reveal';state.time=lengths.reveal;state.breaking=0;state.commercial=0;
      state.roundScore=Math.round(40+clamp(state.actions,0,14)*2+Math.min(15,state.twists*4)+Math.min(10,state.cutCount*2)+state.anchorSaves*2);
      if(!players.some(p=>!p.roles.includes('anchor'))){const n=2+Math.floor(Math.random()*3);for(let i=0;i<n;i++)state.votes['cpu'+i]=2+Math.round(Math.random());}
      log('The broadcast is over. Producers: rate the anchors on your phones.');
      $('reveal-overlay').hidden=false;tone('sting');
    }else if(state.phase==='reveal'){
      const responses=Object.values(state.votes);
      const confidence=responses.length?Math.round(responses.reduce((a,b)=>a+b,0)/responses.length*9):15;
      const final=clamp(state.roundScore+confidence,0,100);
      state.total+=final;state.roundResults.push(final);
      for(const id of state.anchorsNow)(state.anchorScores[id]||=[]).push(final);
      state.history.push({title:item().title,anchors:state.anchorsNow.map(nameOf),score:final});
      if(state.round>=state.rounds-1)finish();
      else {
        const keep=state;
        const next=keep.round+1;
        state=makeState();
        for(const k of ['rounds','total','roundResults','anchorScores','producerCalls','names','history'])state[k]=keep[k];
        state.round=next;state.phase='prep';deal();
        $('reveal-overlay').hidden=true;
        players=roster();startRound();
        log('BROADCAST '+(next+1)+' — '+(state.anchorsNow.map(nameOf).join(' & ')||'the CPU desk')+' takes the anchor desk.');
      }
    }
  }
  function finish(){
    state.phase='final';$('reveal-overlay').hidden=true;$('final-overlay').hidden=false;
    const avg=Math.round(state.total/state.roundResults.length);
    $('final-score').textContent=avg;
    $('final-title').textContent=avg>=80?'The network is still trusted.':avg>=65?'Nobody has turned us off yet.':'We have received several letters.';
    $('final-copy').textContent=state.roundResults.length+' broadcasts. The anchors really spoke, and the crew judged the delivery.';
    $('final-rounds').innerHTML=state.history.map((h,i)=>'<li><b>'+(i+1)+'</b><span>'+clean(h.title)+'</span><small>'+clean(h.anchors.join(' & ')||'CPU desk')+'</small><strong>'+h.score+'</strong></li>').join('');
    const awards=[];
    const anchors=Object.entries(state.anchorScores).map(([id,list])=>({id,name:nameOf(Number(id)),best:Math.max(...list)})).sort((a,b)=>b.best-a.best);
    if(anchors[0])awards.push(['ANCHOR OF THE NIGHT',anchors[0].name,anchors[0].best+' credibility']);
    const crew=Object.entries(state.producerCalls).sort((a,b)=>b[1]-a[1]);
    if(crew[0])awards.push(['BUSIEST PRODUCER',nameOf(Number(crew[0][0])),crew[0][1]+(crew[0][1]===1?' production call':' production calls')]);
    if(anchors.length>1){const low=anchors[anchors.length-1];awards.push(['MOST BRAVE',low.name,'Kept a straight face. Mostly.']);}
    $('final-awards').innerHTML=(awards.length?awards:[['THE CPU DESK','Robots','Grab your phones and take the anchor desk.']]).map(a=>'<li><span>'+clean(a[0])+'</span><strong>'+clean(a[1])+'</strong><small>'+clean(a[2])+'</small></li>').join('');
    tone('sting');
  }
  function twist(){
    const t=state.twistOrder[state.twists%state.twistOrder.length];state.twists++;
    state.ticker='BREAKING UPDATE: '+t;state.breaking=5;log('BREAKING UPDATE: '+t);tone('alert');
    for(const id of state.anchorsNow)buzz(id,[60,40,60]);
  }
  function record(index,data){
    if(!data||typeof data!=='object')return;
    const p=players.find(x=>x.id===index);if(!p)return;
    const action=String(data.action||'');
    if((action==='start'&&state.phase==='lobby')||(action==='rematch'&&state.phase==='final')){begin();return;}
    if(state.phase==='lobby'||state.phase==='final')return;
    const value=Number(data.value);
    const now=performance.now();
    if(now-(actionAt.get(index)||0)<450)return;
    const allowed=role=>p.roles.includes(role);
    let success=false;
    const prep=state.phase==='prep',live=state.phase==='live';
    if(prep&&action==='story'&&allowed('editor')&&Number.isInteger(value)&&value>=0&&value<state.offered.length){
      state.story=value;state.visual=item().scene;state.lower=0;state.ticker=item().ticker;
      state.twistOrder=[...shuffle([...item().twists]),...shuffle([...anyTwists]).slice(0,4)];
      log('STORY LOCKED: '+item().title);success=true;
    }
    if((prep||live)&&action==='visual'&&allowed('graphics')&&Number.isInteger(value)&&value>=0&&value<6){
      state.visual=value;log('The graphics desk rolled a new visual on the screen.');success=true;
    }
    if((prep||live)&&action==='lower'&&allowed('graphics')&&Number.isInteger(value)&&value>=0&&value<3){
      state.lower=value;log('The lower third has changed. Anchors, please keep up.');success=true;
    }
    if((prep||live)&&action==='prompt'&&allowed('prompter')&&Number.isInteger(value)&&value>=0&&value<state.prompts.length){
      state.prompt=value;log('The teleprompter operator sent a fresh line.');success=true;
    }
    if(live&&action==='twist'&&allowed('editor')&&now-(actionAt.get('twist')??-1e9)>20000){
      twist();actionAt.set('twist',now);success=true;
    }
    if((prep||live)&&action==='cut'&&allowed('director')&&now-(actionAt.get('cut')??-1e9)>2800){
      state.camera=state.camera==='close'?'wide':'close';state.cutCount++;log('DIRECTOR: camera cuts to a '+state.camera+' shot.');actionAt.set('cut',now);success=true;
    }
    if(live&&action==='breaking'&&allowed('director')&&now-(actionAt.get('breaking')??-1e9)>16000){
      state.breaking=6;state.wasBreaking=true;log('THIS JUST IN: the newsroom has something else to worry about.');actionAt.set('breaking',now);success=true;tone('alert');
    }
    if(live&&action==='ad'&&allowed('director')&&!state.wasAd){
      state.wasAd=true;state.commercial=7;log('An unexpected sponsor has interrupted the broadcast.');success=true;tone('sting');
    }
    if(live&&action==='rescue'&&allowed('anchor')&&now-(actionAt.get('rescue')??-1e9)>23000){
      state.anchorSaves++;state.promptOverride=rescueLine;log('ANCHOR REGAINED CONTROL with a confident pivot.');actionAt.set('rescue',now);success=true;
    }
    if(state.phase==='reveal'&&action==='vote'&&Number.isInteger(value)&&value>=1&&value<=3&&!allowed('anchor')){
      state.votes[index]=value;log('One more producer has rated the straight-face performance.');success=true;
    }
    if(success){
      actionAt.set(index,now);state.actions++;
      if(action!=='vote'){state.producerCalls[index]=(state.producerCalls[index]||0)+(allowed('anchor')?0:1);tone('tap');}
      if(action==='prompt')state.promptOverride=null;
      render();
    }
  }
  // CPU producers fill in when nobody is behind the glass, so the show always runs.
  function cpuCrew(now){
    if(players.some(p=>!p.roles.includes('anchor')))return;
    if(now<cpuAt)return;
    cpuAt=now+(state.phase==='live'?6000:4500)+Math.random()*4000;
    const prep=state.phase==='prep';
    const choice=prep?['story','lower','prompt','cut'][Math.floor(Math.random()*4)]:['twist','cut','lower','prompt','breaking','ad'][Math.floor(Math.random()*6)];
    if(choice==='story'){state.story=Math.floor(Math.random()*3);state.visual=item().scene;state.ticker=item().ticker;state.twistOrder=[...shuffle([...item().twists]),...shuffle([...anyTwists]).slice(0,4)];log('CPU EDITOR locked: '+item().title);}
    if(choice==='lower'){state.lower=Math.floor(Math.random()*3);log('CPU graphics changed the lower third.');}
    if(choice==='prompt'){state.prompt=Math.floor(Math.random()*state.prompts.length);state.promptOverride=null;log('CPU teleprompter sent a fresh line.');}
    if(choice==='cut'){state.camera=state.camera==='close'?'wide':'close';state.cutCount++;}
    if(choice==='twist'&&now-(actionAt.get('twist')??-1e9)>20000){twist();actionAt.set('twist',now);}
    if(choice==='breaking'&&!state.wasBreaking){state.breaking=6;state.wasBreaking=true;log('THIS JUST IN: the newsroom has something else to worry about.');}
    if(choice==='ad'&&!state.wasAd&&state.time<lengths.live*.6){state.wasAd=true;state.commercial=7;log('An unexpected sponsor has interrupted the broadcast.');}
    state.actions++;
  }
  function describe(){
    const data={};
    const nextAnchors=state.phase==='lobby'?anchorIds(0):state.round<state.rounds-1?anchorIds(state.round+1):[];
    for(const p of players){
      const myBest=state.anchorScores[p.id]?Math.max(...state.anchorScores[p.id]):null;
      data[p.id]={
        player:p.name,roles:p.roles.map(id=>({id,name:roleLabels[id]})),phase:state.phase,
        remaining:Math.ceil(state.time),round:state.round+1,rounds:state.rounds,headline:item().title,
        story:state.story,visual:state.visual,lower:state.lower,prompt:state.prompt,
        stories:state.offered.map(i=>stories[i].title),lowers:item().lowers,
        prompts:state.prompts.map(i=>genericPrompts[i]),voted:Object.hasOwn(state.votes,p.id),
        canTwist:performance.now()-(actionAt.get('twist')??-1e9)>20000,
        canBreak:performance.now()-(actionAt.get('breaking')??-1e9)>16000,
        canAd:!state.wasAd,canRescue:performance.now()-(actionAt.get('rescue')??-1e9)>23000,
        anchorNext:state.phase==='lobby'?(nextAnchors.includes(p.id)?'You open the show on the anchor desk.':null):nextAnchors.includes(p.id)&&!p.roles.includes('anchor')?'You are on the anchor desk next broadcast.':null,
        result:state.phase==='final'?{score:Math.round(state.total/Math.max(1,state.roundResults.length)),best:myBest}:null,
        hint:state.phase==='prep'?(p.roles.includes('anchor')?'You are the anchor this round. Read the story off the TV and practice your serious face.':'Shape the rundown on your phone. The anchor performs it live.'):
          state.phase==='live'?(p.roles.includes('anchor')?'Speak to the room. Treat every surprise as real news.':'Keep the anchor on their toes. Twists, cuts and ads are on your phone.'):
          state.phase==='reveal'?'Rate the anchor on your phone, then check the TV.':state.phase==='lobby'?'Everyone gets a turn at the anchor desk.':'That is a wrap.'
      };
    }
    return data;
  }
  function render(){
    $('round-label').textContent=state.phase==='lobby'?'STUDIO PREVIEW':state.phase==='final'?'SEASON COMPLETE':'BROADCAST '+(state.round+1)+' / '+state.rounds;
    $('timer').textContent=String(Math.floor(Math.ceil(state.time)/60)).padStart(2,'0')+':'+String(Math.ceil(state.time)%60).padStart(2,'0');
    $('phase').textContent={lobby:'STANDBY',prep:'PRE-PRODUCTION',live:'TRANSMITTING',reveal:'AUDIENCE REVIEW',final:'OFF AIR'}[state.phase];
    $('live-indicator').classList.toggle('active',state.phase==='live');
    $('live-indicator').lastChild.textContent=state.phase==='live'?' ON AIR':state.phase==='prep'?' REHEARSAL':' STANDBY';
    $('broadcast').dataset.camera=state.camera;
    $('broadcast').dataset.breaking=String(state.breaking>0);
    $('art-frame').dataset.scene=state.visual;
    $('art-count').textContent='FILE '+String(state.visual+1).padStart(2,'0')+' / 06';
    $('headline').textContent=state.phase==='lobby'?'THE NEWS YOU CAN ALMOST BELIEVE.':item().title;
    const anchorNames=state.anchorsNow.map(nameOf).join(' & ');
    $('intro').textContent=state.phase==='lobby'?'Assemble a news broadcast. Perform it with complete confidence.':state.phase==='prep'?'PRODUCTION IS BUILDING THE SHOW · '+(anchorNames?anchorNames+', rehearse your poker face.':'Anchors, rehearse your poker face.'):'A thoroughly reliable news report on a completely normal day.';
    $('show-day').textContent=state.phase==='live'?(anchorNames?'WITH '+anchorNames.toUpperCase():'BREAKING WITH TRADITION'):state.phase==='prep'?'THE EVENING RUNDOWN':'YOUR EVENING, SORT OF';
    $('story-title').textContent=item().title;
    $('story-deck').textContent=item().deck;
    $('script-kicker').textContent=state.phase==='live'?'ANCHOR — READ ALOUD & IMPROVISE':'PRODUCER’S RUNDOWN';
    $('prompter').textContent=state.promptOverride||genericPrompts[state.prompts[state.prompt]??0];
    $('lower-headline').textContent=item().lowers[state.lower];
    $('lower-tag').textContent=state.breaking>0?'THIS IS AN ACTUAL UPDATE':'PNN / TOP STORY';
    $('breaking').textContent=state.breaking>0?'BREAKING NEWS':'TOP STORY';
    $('crawl').textContent=state.ticker;
    $('source-bug').textContent=state.phase==='live'?'PNN / LIVE EVIDENCE':'PNN / EXCLUSIVE';
    $('commercial').hidden=!(state.commercial>0&&state.phase==='live');
    if(state.commercial>0){const c=commercials[state.ad%commercials.length];$('commercial-title').textContent=c[0];$('commercial').querySelector('p').textContent=c[1];}
    for(const [id,active] of [['step-1',state.phase==='prep'],['step-2',state.phase==='live'],['step-3',state.phase==='reveal']])$(id).classList.toggle('active',active);
    $('reveal-score').textContent=Math.min(100,state.roundScore+Object.values(state.votes).length*4);
    $('reveal-title').textContent=state.roundScore>=64?'That was almost plausible.':'We have some questions.';
    $('reveal-copy').textContent=(anchorNames?anchorNames+' on ':'')+item().title+' · '+state.actions+' production calls, '+state.twists+' breaking twists, '+Object.keys(state.votes).length+' votes so far.';
    const nextNames=state.round<state.rounds-1?anchorIds(state.round+1).map(nameOf).join(' & '):'';
    $('reveal-next').textContent=state.round>=state.rounds-1?'The season is coming to an end…':'Next broadcast in '+Math.ceil(state.time)+' seconds'+(nextNames?' · '+nextNames+' takes the anchor desk.':'.');
    const anchors=players.filter(p=>p.roles.includes('anchor'));
    $('anchors').textContent=anchors.length?anchors.map(p=>p.name).join(' & ')+' — live on the anchor desk.':'No anchor yet. The CPU desk is reading the news.';
    const crew=players.filter(p=>!p.roles.includes('anchor'));
    $('crew').textContent=crew.length?crew.map(p=>p.name+': '+p.roles.map(id=>roleLabels[id]).join(' / ')).join(' · '):'CPU producers are running the desk.';
    $('rundown-title').textContent=item().title;
    $('rundown-body').textContent=state.phase==='prep'?'Pick the story, graphics and prompter line before the timer runs out.':item().deck;
    $('cues').replaceChildren(...(state.cues.length?state.cues:['Gather the crew and start the broadcast.']).map(line=>{
      const li=document.createElement('li');li.textContent=line;return li;
    }));
    renderJoin();
  }
  function renderJoin(){
    if($('start-overlay').hidden)return;
    const first=anchorIds(0);
    const seats=[];
    for(let i=0;i<Math.max(4,players.length);i++){
      const p=players[i];
      seats.push(p?'<li class="seat filled'+(first.includes(p.id)?' anchor':'')+'"><b>'+clean(p.name)+'</b><span>'+(first.includes(p.id)?'Opens on the anchor desk':'Production crew')+'</span></li>':'<li class="seat"><b>Open seat</b><span>'+(i<3?'Join from the lobby':'Optional')+'</span></li>');
    }
    const html=seats.join('');
    if($('seats').innerHTML!==html)$('seats').innerHTML=html;
    const invite=window.couchJoinstick?.invite?.();
    $('invite').hidden=!invite?.code;
    if(invite?.code){
      $('invite-code').textContent=invite.code;
      if(invite.qrImage&&$('invite-qr').getAttribute('src')!==invite.qrImage)$('invite-qr').src=invite.qrImage;
    }
    const n=players.length;
    $('player-count').textContent=n?n+' phone'+(n===1?'':'s')+' in the studio · '+seasonRounds(n)+' broadcasts so everyone anchors':'No phones yet. Join from the lobby, or roll a CPU demo.';
    $('start').textContent=n?'ROLL THE OPENING TITLES':'WATCH A CPU DEMO';
  }
  function tick(now){
    const delta=Math.min(2,(now-last)/1000);last=now;
    const next=roster();
    if(JSON.stringify(players)!==JSON.stringify(next)){
      players=next;
      if(['prep','live'].includes(state.phase))state.anchorsNow=anchorIds(state.round);
    }
    if(['prep','live','reveal'].includes(state.phase)){
      state.time-=delta;
      if(state.phase!=='reveal')cpuCrew(now);
      if(state.breaking>0)state.breaking=Math.max(0,state.breaking-delta);
      if(state.commercial>0)state.commercial=Math.max(0,state.commercial-delta);
      if(state.time<=0)transition();
    }
    if(now-renderAt>250){render();renderAt=now;}
    requestAnimationFrame(tick);
  }
  $('start').onclick=begin;
  $('again').onclick=begin;
  $('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
  document.querySelector('.end-actions a')?.addEventListener('click',event=>{
    if(!window.couchJoinstick?.backToLobby)return;
    event.preventDefault();window.couchJoinstick.backToLobby();
  });
  window.couchJoinstick?.describe(describe);
  window.couchJoinstick?.onStudioMessage((index,data)=>record(index,data));
  render();requestAnimationFrame(tick);
})();
