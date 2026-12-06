'use strict';
/* LIVE ON AIR — humans perform the broadcast; phones operate the production desk. */
(() => {
  const $=id=>document.getElementById(id);
  const decks=[
    [
      {title:'THE MAYOR IS A GIRAFFE',deck:'After a surprise appointment, City Hall is adjusting the height of its doorframes.',scene:0,ticker:'A very tall public servant has promised a more elevated perspective.',lowers:['GIRAFFE SWORN IN AS CITY OFFICIAL','PUBLIC OFFICIAL REFUSES TO COMMENT ON LEAVES','CITY HALL ORDERS EXTENDED DOORFRAMES'],twists:['The giraffe has been put in charge of parking.','A witness claims the new mayor ate the minutes.','An emergency election is called by the local zoo.']},
      {title:'AN INFLATABLE DUCK BLOCKS THE RING ROAD',deck:'Commuters remain remarkably calm about the 40-foot rubber obstacle.',scene:1,ticker:'Transportation officials are advising commuters to quack responsibly.',lowers:['AN UNUSUAL TRAFFIC DELAY','COMMUTERS TOLD TO STAY AFLOAT','THE DUCK HAS RIGHT OF WAY'],twists:['The duck has requested diplomatic immunity.','Emergency crews report the duck is now charging tolls.','Officials confirm there are two more ducks.']},
      {title:'SCIENTISTS DECLARE THE MOON A POTATO',deck:'A new study overturns astronomy, agriculture, and every school textbook.',scene:2,ticker:'Scientists have not yet agreed on whether the moon should be baked.',lowers:['ONE SMALL STEP FOR ROOT VEGETABLES','NASA URGES CALM OVER SPACE POTATO','THE MOON MAY BE EDIBLE'],twists:['Several astronauts have brought sour cream.','A competing study says it is actually a yam.','The moon has released an official denial.']}
    ],
    [
      {title:'PENGUINS DEMAND THEIR OWN PARADE ROUTE',deck:'Three extremely serious marchers have taken over the city calendar.',scene:3,ticker:'Officials are reminding residents not to feed the marching band.',lowers:['TINY MARCH, MAJOR DISRUPTION','PENGUINS REFUSE TO MARCH IN SINGLE FILE','PARADE ORGANIZERS IN HOT WATER'],twists:['The parade is expected to last until spring.','The penguins are seeking a marching permit for Antarctica.','One penguin has resigned over artistic differences.']},
      {title:'WEATHER SERVICE FORECASTS SOCK SHOWERS',deck:'Meteorologists are advising the public to carry matching pairs.',scene:4,ticker:'Scattered ankle socks expected with a chance of lost laundry.',lowers:['SOCK FRONT MOVES IN FROM THE WEST','RESIDENTS URGED TO BRING MATCHING PAIRS','LAUNDRY EMERGENCY REMAINS ACTIVE'],twists:['Forecasters are now tracking a category-four mitten.','A school has closed due to a buildup of wool.','The weather service admits it misplaced the other sock.']},
      {title:'PIGEON HOLDS UNAUTHORIZED PRESS CONFERENCE',deck:'The bird insists it has never stolen a single french fry.',scene:5,ticker:'The pigeons have repeatedly declined to answer questions about breadcrumbs.',lowers:['BIRD REFUSES TO TAKE QUESTIONS','PIGEON DECLARES INDEPENDENCE','PRESS CORPS DEMANDS MORE CRUMBS'],twists:['Reporters discovered the pigeon is running for office.','The bird was escorted away by another bird.','A second pigeon is challenging the statement.']}
    ],
    [
      {title:'CITY HALL REPLACES PARKING METERS WITH DUCKS',deck:'The new system accepts breadcrumbs, compliments, and no cash.',scene:1,ticker:'Drivers are asked not to argue with the parking attendants.',lowers:['PARKING ENFORCEMENT GETS FEATHERY','DUCK PARKING PROGRAM BEGINS MONDAY','MUNICIPAL PLAN MAKES A SPLASH'],twists:['The ducks have formed a union overnight.','Meters are reportedly migrating south.','The city is considering installing larger breadcrumbs.']},
      {title:'MYSTERIOUS PIGEON CLAIMS TO OWN THE MOON',deck:'A televised statement offers very little supporting documentation.',scene:5,ticker:'Ownership documents were found written entirely in breadcrumbs.',lowers:['LUNAR PROPERTY DISPUTE ESCALATES','PIGEON FILES LAND CLAIM ON MOON','ASTRONAUTS SEEK LEGAL ADVICE'],twists:['The moon has counter-sued for damages.','Several other birds are claiming inheritance rights.','A potato expert has entered the dispute.']},
      {title:'THE NATIONAL SOCK RESERVE GOES MISSING',deck:'Leaders urge calm while officials search the nation’s dryers.',scene:4,ticker:'The central sock bank will hold a press conference after laundry day.',lowers:['NATIONAL SOCK RESERVE VANISHES','ECONOMISTS FEAR A PAIRING CRISIS','EMERGENCY LAUNDRY SUMMIT ANNOUNCED'],twists:['Evidence suggests the socks left voluntarily.','All remaining socks have been assigned bodyguards.','A penguin has offered to negotiate their return.']}
    ]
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
  ];
  const commercials=[
    ['THE CONCEPT OF TRUST','Now available in convenient family-size cans.'],
    ['PREMIUM AIR','Breathe like somebody who owns a yacht.'],
    ['ANOTHER MONDAY','This week, get one absolutely free.'],
    ['OFFICIAL PNN MUGS','Professionally filled with very little information.'],
  ];
  const roleLabels={anchor:'On-air talent',editor:'Story editor',graphics:'Graphics desk',director:'Control director',prompter:'Teleprompter'};
  const test=new URLSearchParams(location.search).get('test')==='1';
  const lengths=test?{prep:15,live:25,reveal:8}:{prep:60,live:125,reveal:22};
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const clean=v=>String(v).replace(/[<>&"']/g,'');
  let last=performance.now(),renderAt=0,players=[],actionAt=new Map(),soundContext;
  function rolesFor(i,n){
    const anchors=n>=5?2:1;
    if(i<anchors)return ['anchor'];
    const p=i-anchors,total=n-anchors;
    if(total===1)return ['editor','graphics','director','prompter'];
    if(total===2)return p===0?['editor','director']:['graphics','prompter'];
    if(total===3)return p===0?['editor','prompter']:p===1?['graphics']:['director'];
    return [['editor'],['graphics'],['director'],['prompter']][p%4];
  }
  function roster(){
    const seen=new Set();
    const p=(window.couchJoinstick?.sample()||[]).filter(x=>!seen.has(x.index)&&seen.add(x.index)).sort((a,b)=>a.index-b.index);
    return p.map((x,i)=>({id:x.index,name:window.couchJoinstick?.label(x.index)||'Phone '+(i+1),roles:rolesFor(i,p.length)}));
  }
  const makeState=()=>({phase:'lobby',round:0,time:lengths.prep,story:0,visual:0,lower:0,prompt:0,
    camera:'standard',breaking:0,commercial:0,ticker:'We take journalism very seriously. The world is under no obligation to do the same.',
    cues:[],actions:0,twists:0,prepared:false,wasBreaking:false,wasAd:false,anchorSaves:0,
    roundScore:0,total:0,votes:{},roundResults:[],cutCount:0});
  let state=makeState();
  const item=()=>decks[state.round][state.story]||decks[0][0];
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
  function begin(){
    state=makeState();state.phase='prep';state.visual=item().scene;state.ticker=item().ticker;
    actionAt.clear();$('start-overlay').hidden=true;$('final-overlay').hidden=true;
    log('PRODUCERS: choose a story, headline graphics and a teleprompter prompt.');
    tone('sting');
  }
  function transition(){
    if(state.phase==='prep'){
      state.phase='live';state.time=lengths.live;state.prepared=true;
      state.ticker=item().ticker;
      log('WE ARE LIVE. Anchors: deliver the story aloud as though none of this is surprising.');
      tone('sting');
    }else if(state.phase==='live'){
      state.phase='reveal';state.time=lengths.reveal;state.breaking=0;state.commercial=0;
      state.roundScore=Math.round(40+clamp(state.actions,0,14)*2+Math.min(15,state.twists*4)+state.cutCount*2+state.anchorSaves*2);
      log('The broadcast is over. Production team: rate the anchors on your phones.');
      $('reveal-overlay').hidden=false;tone('sting');
    }else if(state.phase==='reveal'){
      const responses=Object.values(state.votes);
      const confidence=responses.length?Math.round(responses.reduce((a,b)=>a+b,0)/responses.length*9):15;
      const final=clamp(state.roundScore+confidence,0,100);
      state.total+=final;state.roundResults.push(final);
      if(state.round===2){
        state.phase='final';$('reveal-overlay').hidden=true;$('final-overlay').hidden=false;
        $('final-score').textContent=Math.round(state.total/3);
        $('final-title').textContent=state.total/3>=80?'The network is still trusted.':'Nobody has turned us off yet.';
        $('final-copy').textContent='Three broadcasts. '+state.roundResults.join(' / ')+' credibility points. A reminder: anchors really spoke, and your votes helped judge the delivery.';
        tone('sting');
      }else {
        const next=state.round+1;
        state=makeState();state.round=next;state.phase='prep';state.visual=item().scene;
        $('reveal-overlay').hidden=true;
        log('ROUND '+(next+1)+' — THE NEW NEWSROOM IS OPEN. Build the next disaster.');
      }
    }
  }
  function record(index,data){
    if(!data||typeof data!=='object'||state.phase==='lobby'||state.phase==='final')return;
    const p=players.find(x=>x.id===index);if(!p)return;
    const action=String(data.action||'');
    const value=Number(data.value);
    const now=performance.now();
    if(now-(actionAt.get(index)||0)<450)return;
    const allowed=role=>p.roles.includes(role);
    let success=false;
    const prep=state.phase==='prep',live=state.phase==='live';
    if(prep&&action==='story'&&allowed('editor')&&Number.isInteger(value)&&value>=0&&value<3){
      state.story=value;state.visual=item().scene;state.lower=0;state.ticker=item().ticker;
      log('STORY LOCKED: '+item().title);success=true;
    }
    if((prep||live)&&action==='visual'&&allowed('graphics')&&Number.isInteger(value)&&value>=0&&value<6){
      state.visual=value;log('The graphics desk rolled a new visual on the screen.');success=true;
    }
    if((prep||live)&&action==='lower'&&allowed('graphics')&&Number.isInteger(value)&&value>=0&&value<3){
      state.lower=value;log('The lower third has changed. Anchors, please keep up.');success=true;
    }
    if((prep||live)&&action==='prompt'&&allowed('prompter')&&Number.isInteger(value)&&value>=0&&value<genericPrompts.length){
      state.prompt=value;log('The teleprompter operator sent a fresh instruction.');success=true;
    }
    if(live&&action==='twist'&&allowed('editor')&&now-(actionAt.get('twist')||0)>20000){
      const twist=item().twists[state.twists%3];state.twists++;state.ticker='BREAKING UPDATE: '+twist;
      state.breaking=5;log('BREAKING UPDATE: '+twist);actionAt.set('twist',now);success=true;tone('alert');
    }
    if((prep||live)&&action==='cut'&&allowed('director')&&now-(actionAt.get('cut')||0)>2800){
      state.camera=state.camera==='close'?'wide':'close';state.cutCount++;log('DIRECTOR: camera cuts to '+state.camera+' shot.');actionAt.set('cut',now);success=true;
    }
    if(live&&action==='breaking'&&allowed('director')&&now-(actionAt.get('breaking')||0)>16000){
      state.breaking=6;state.wasBreaking=true;log('THIS JUST IN — the newsroom has something else to worry about.');actionAt.set('breaking',now);success=true;tone('alert');
    }
    if(live&&action==='ad'&&allowed('director')&&!state.wasAd){
      state.wasAd=true;state.commercial=7;log('An unexpected sponsor has interrupted the broadcast.');success=true;tone('sting');
    }
    if(live&&action==='rescue'&&allowed('anchor')&&now-(actionAt.get('rescue')||0)>23000){
      state.anchorSaves++;state.prompt=6;log('ANCHOR REGAINED CONTROL: a convincing pivot to the latest update.');actionAt.set('rescue',now);success=true;
    }
    if(state.phase==='reveal'&&action==='vote'&&Number.isInteger(value)&&value>=1&&value<=3&&!allowed('anchor')){
      state.votes[index]=value;log('One more producer has rated the straight-face performance.');success=true;
    }
    if(success){actionAt.set(index,now);state.actions++;if(action!=='vote')tone('tap');render();}
  }
  function describe(){
    const data={};
    for(const p of players){
      data[p.id]={
        player:p.name,roles:p.roles.map(id=>({id,name:roleLabels[id]})),phase:state.phase,
        remaining:Math.ceil(state.time),round:state.round+1,headline:item().title,
        story:state.story,visual:state.visual,lower:state.lower,prompt:state.prompt,
        stories:decks[state.round].map(x=>x.title),lowers:item().lowers,
        prompts:genericPrompts,voted:Object.hasOwn(state.votes,p.id),
        canTwist:performance.now()-(actionAt.get('twist')||0)>20000,
        canBreak:performance.now()-(actionAt.get('breaking')||0)>16000,
        canAd:!state.wasAd,canRescue:performance.now()-(actionAt.get('rescue')||0)>23000,
        hint:state.phase==='prep'?'Shape the rundown on your phone; the anchors will perform it live.':
          state.phase==='live'?'Watch the shared screen and keep talking. Producers can still change everything.':
          'Vote on the anchors’ performance, then check the shared screen.'
      };
    }
    return data;
  }
  function render(){
    $('round-label').textContent=state.phase==='lobby'?'STUDIO PREVIEW':state.phase==='final'?'SEASON COMPLETE':'BROADCAST '+(state.round+1)+' / 3';
    $('timer').textContent=String(Math.floor(Math.ceil(state.time)/60)).padStart(2,'0')+':'+String(Math.ceil(state.time)%60).padStart(2,'0');
    $('phase').textContent={lobby:'STANDBY',prep:'PRE-PRODUCTION',live:'TRANSMITTING',reveal:'AUDIENCE REVIEW',final:'OFF AIR'}[state.phase];
    $('live-indicator').classList.toggle('active',state.phase==='live');
    $('live-indicator').lastChild.textContent=state.phase==='live'?' ON AIR':state.phase==='prep'?' REHEARSAL':' STANDBY';
    $('broadcast').dataset.camera=state.camera;
    $('broadcast').dataset.breaking=String(state.breaking>0);
    $('art-frame').dataset.scene=state.visual;
    $('art-count').textContent='FILE '+String(state.visual+1).padStart(2,'0')+' / 06';
    $('headline').textContent=state.phase==='lobby'?'THE NEWS YOU CAN ALMOST BELIEVE.':item().title;
    $('intro').textContent=state.phase==='lobby'?'Assemble a news broadcast. Perform it with complete confidence.':state.phase==='prep'?'PRODUCTION IS BUILDING THE SHOW · Anchors, rehearse your poker face.':'A thoroughly reliable news report on a completely normal day.';
    $('show-day').textContent=state.phase==='live'?'BREAKING WITH TRADITION':state.phase==='prep'?'THE EVENING RUNDOWN':'YOUR EVENING, SORT OF';
    $('story-title').textContent=item().title;
    $('story-deck').textContent=item().deck;
    $('script-kicker').textContent=state.phase==='live'?'ANCHORS — READ ALOUD & IMPROVISE':'PRODUCER’S RUNDOWN';
    $('prompter').textContent=genericPrompts[state.prompt];
    $('lower-headline').textContent=item().lowers[state.lower];
    $('lower-tag').textContent=state.breaking>0?'THIS IS AN ACTUAL UPDATE':'PNN / TOP STORY';
    $('breaking').textContent=state.breaking>0?'BREAKING NEWS':'TOP STORY';
    $('crawl').textContent=state.ticker;
    $('source-bug').textContent=state.phase==='live'?'PNN / LIVE EVIDENCE':'PNN / EXCLUSIVE';
    $('commercial').hidden=!(state.commercial>0&&state.phase==='live');
    if(state.commercial>0){const c=commercials[state.round%commercials.length];$('commercial-title').textContent=c[0];$('commercial').querySelector('p').textContent=c[1];}
    for(const [id,active] of [['step-1',state.phase==='prep'],['step-2',state.phase==='live'],['step-3',state.phase==='reveal']])$(id).classList.toggle('active',active);
    $('reveal-score').textContent=Math.min(100,state.roundScore+Object.values(state.votes).length*4);
    $('reveal-title').textContent=state.roundScore>=64?'That was almost plausible.':'We have some questions.';
    $('reveal-copy').textContent=item().title+' — '+state.actions+' production calls, '+state.twists+' breaking twists, '+Object.keys(state.votes).length+' producer votes so far.';
    $('reveal-next').textContent=state.round===2?'The broadcast season is coming to an end…':'Next broadcast in '+Math.ceil(state.time)+' seconds.';
    const anchors=players.filter(p=>p.roles.includes('anchor'));
    $('anchors').textContent=anchors.length?anchors.map(p=>p.name).join(' & ')+' — actual humans with actual microphones (optional).':'No anchors connected yet. You can still rehearse in demo mode.';
    const crew=players.filter(p=>!p.roles.includes('anchor'));
    $('crew').textContent=crew.length?crew.map(p=>p.name+': '+p.roles.map(id=>roleLabels[id]).join(' / ')).join(' · '):'No production team connected yet.';
    $('player-count').textContent=players.length+' phone'+(players.length===1?'':'s')+' in the studio';
    $('rundown-title').textContent=item().title;
    $('rundown-body').textContent=state.phase==='prep'?'Select all production elements before the timer runs out.':item().deck;
    $('cues').replaceChildren(...(state.cues.length?state.cues:['Gather the crew, select an anchor, and start the broadcast.']).map(line=>{
      const li=document.createElement('li');li.textContent=line;return li;
    }));
  }
  function tick(now){
    const delta=Math.min(2,(now-last)/1000);last=now;
    const next=roster();
    if(JSON.stringify(players)!==JSON.stringify(next))players=next;
    if(['prep','live','reveal'].includes(state.phase)){
      state.time-=delta;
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
  window.couchJoinstick?.describe(describe);
  window.couchJoinstick?.onStudioMessage((index,data)=>record(index,data));
  render();requestAnimationFrame(tick);
})();
