'use strict';
/* CONTROL ROOM — host-authoritative simulation. No network state is trusted from a phone. */
(() => {
  const $ = id => document.getElementById(id);
  const roles = [
    {id:'ops', name:'Operations', description:'Manage the gate, staff and guest flow.'},
    {id:'eng', name:'Engineering', description:'Keep the lights on and repair everything.'},
    {id:'finance', name:'Finance', description:'Expand the pier, balance the books.'},
    {id:'guest', name:'Guest Experience', description:'Keep the crowd smiling, even during catastrophe.'},
  ];
  // Each step is [department that acts, the correct procedure]. The procedure is shown on a
  // different player's phone, so the team has to talk to each other.
  const events = [
    {title:'THE FERRIS WHEEL HAS OPINIONS',text:'The wheel has stopped midair, and the passengers are rating the experience.',zone:0,tasks:[['ops','Clear the landing'],['eng','Reset the wheel motor'],['guest','Calm the passengers']],damage:{joy:7,power:9},time:90},
    {title:'COASTER POWER SURGE',text:'The skyline coaster accidentally borrowed every watt on the pier.',zone:1,tasks:[['eng','Isolate the circuit'],['finance','Authorize spare parts'],['eng','Replace the relay']],damage:{power:17,joy:3},time:90},
    {title:'SPLASH POINT GETS CREATIVE',text:'The water ride is delivering guests to the souvenir shop instead of the exit.',zone:2,tasks:[['ops','Redirect the queue'],['eng','Repair the exit gate'],['guest','Hand out apologies']],damage:{queue:16,joy:5},time:90},
    {title:'PIGEON UNION WALKOUT',text:'The pier pigeons have occupied the snack bar and demand better crumbs.',zone:0,tasks:[['guest','Distract the pigeons'],['finance','Negotiate a crumb budget'],['ops','Dispatch cleanup']],damage:{joy:5,queue:13},time:88},
    {title:'MYSTERY SMOKE ON THE COASTER',text:'The fog machine is having an identity crisis. Nobody knows who installed it.',zone:1,tasks:[['eng','Cut the fog machine'],['ops','Reopen the platform']],damage:{joy:6,power:6},time:78},
    {title:'GUESTS HAVE FORMED A PARADE',text:'A spontaneous parade has blocked the entire entrance. Nobody knows its purpose.',zone:2,tasks:[['ops','Draw a parade route'],['guest','Turn it into a festival']],damage:{queue:22},time:76},
    {title:'THE LIGHTHOUSE IS DISCO NOW',text:'The emergency beacon is cycling through nightclub settings. Boats are concerned.',zone:2,tasks:[['finance','Approve backup bulbs'],['eng','Retune the beacon']],damage:{power:9,joy:4},time:76},
    {title:'A POPCORN-BASED ECONOMY',text:'Guests will only accept popcorn as currency. The registers have stopped making sense.',zone:0,tasks:[['finance','Restore cash registers'],['guest','Honor popcorn for one day']],damage:{joy:4,queue:9},time:76},
    {title:'SOUVENIR SHOP MELTDOWN',text:'Every plush seagull is mysteriously singing the same song.',zone:1,tasks:[['guest','Recall plush seagulls'],['eng','Unplug the speakers']],damage:{joy:6,power:4},time:80},
    {title:'THE CAROUSEL HORSES ESCAPED',text:'Six wooden horses are trotting toward the parking lot. Two of them look smug.',zone:0,tasks:[['ops','Close the boardwalk'],['guest','Lure them with carrots'],['eng','Bolt the poles back on']],damage:{joy:6,queue:10},time:92},
    {title:'SEAGULL HEIST AT THE FRY STAND',text:'A coordinated flock just took every fry on the pier. They had a plan.',zone:2,tasks:[['guest','Hand out free fries'],['finance','File an insurance claim']],damage:{joy:8},time:74},
    {title:'SPLASH POINT IS NOW A HOT TUB',text:'The water ride is a pleasant 104 degrees. Guests refuse to leave.',zone:2,tasks:[['eng','Lower the boiler'],['finance','Charge spa prices'],['ops','Rotate the bathers']],damage:{power:8,queue:12},time:90},
    {title:'COTTON CANDY CLOUD',text:'The spinner will not stop. A pink cloud is drifting over the coaster.',zone:1,tasks:[['eng','Switch off the spinner'],['ops','Evacuate the sticky zone'],['guest','Offer free napkins']],damage:{joy:5,power:5},time:90},
    {title:'MASCOT STUCK IN A CLAW MACHINE',text:'Captain Gull went in for a prize and is now the prize.',zone:0,tasks:[['ops','Find the machine key'],['finance','Refund forty tokens'],['guest','Announce a photo op']],damage:{joy:7},time:88},
    {title:'THE GENERATOR STARTED A PODCAST',text:'Every speaker on the pier is now playing a two-hour episode about voltage.',zone:1,tasks:[['eng','Mute the generator'],['finance','Cancel the sponsorship']],damage:{power:10,joy:3},time:76},
    {title:'HIGH TIDE ON THE LOWER DECK',text:'The ocean has decided to visit. It did not buy a ticket.',zone:2,tasks:[['ops','Raise the walkway'],['eng','Start the bilge pumps'],['guest','Hand out rain ponchos']],damage:{queue:14,power:6},time:92},
    {title:'A VERY FAMOUS INFLUENCER ARRIVES',text:'Three million followers are watching the pier live. Please look busy.',zone:0,tasks:[['finance','Comp the VIP pass'],['guest','Roll out the red carpet'],['ops','Hold the coaster line']],damage:{queue:12,joy:3},time:88},
    {title:'BUMPER CARS WENT SELF-DRIVING',text:'The cars have unionized with the pigeons and are blocking the arcade.',zone:1,tasks:[['eng','Pull the master breaker'],['ops','Clear the arena']],damage:{power:8,joy:5},time:78},
    {title:'THE WHEEL IS SPINNING BACKWARDS',text:'Riders report they are getting younger. Legal would like a word.',zone:0,tasks:[['eng','Reverse the gearbox'],['guest','Call it a new ride']],damage:{joy:6,power:6},time:78},
    {title:'FIREWORKS WENT OFF AT NOON',text:'The finale happened six hours early. Nobody saw it, but everyone heard it.',zone:2,tasks:[['ops','Sweep the pier'],['finance','Pay the city fine'],['guest','Start a slow clap']],damage:{joy:7,queue:8},time:90},
  ];
  // Wrong-but-plausible procedures mixed in with the real ones on the acting phone.
  const decoyExtras = {
    ops:['Lock every turnstile','Send everyone home','Open the staff exit'],
    eng:['Kick the control panel','Reboot the pigeons','Turn it off and on again'],
    finance:['Freeze all spending','Sell the lighthouse','Raise ticket prices'],
    guest:['Start a sing-along','Blame the seagulls','Offer a free hat'],
  };
  const procedurePool = {};
  for (const event of events) for (const [role,label] of event.tasks) (procedurePool[role] ||= new Set()).add(label);
  for (const [role,list] of Object.entries(decoyExtras)) for (const label of list) procedurePool[role].add(label);
  const actionRoles = {
    gate:'ops',hire:'ops',reroute:'ops',
    grid:'eng',maintain:'eng',
    upgrade:'finance',loan:'finance',
    show:'guest',soothe:'guest',
  };
  const costs = [440,650,920];
  const upgrades = ['MORE RIDE CAPACITY','HIGH-EFFICIENCY GENERATOR','EXPRESS WALKWAYS'];
  const debug = new URLSearchParams(location.search).get('test') === '1';
  const duration = debug ? 90 : 540;
  const wrongPenalty = 10;
  let state, seq = 0, lastTick = performance.now(), refreshAt = 0, cpuActAt = 0;
  let players = [], recentIds = [], actionsAt = new Map(), lastIssueHtml = '';

  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const clean = str => String(str).replace(/[<>&"']/g, '');
  const plural = (n,one,many=one+'s') => n+' '+(n===1?one:many);
  const roleName = id => roles.find(r=>r.id===id)?.name || id;
  const shuffle = list => {
    for (let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    return list;
  };
  const roleList = (idx, count) => {
    if (count === 1) return ['ops','eng','finance','guest'];
    if (count === 2) return idx === 0 ? ['ops','finance'] : ['eng','guest'];
    if (count === 3) return idx === 2 ? ['finance','guest'] : [roles[idx].id];
    return [roles[idx % 4].id];
  };
  function getRoster() {
    const sampled = window.couchJoinstick?.sample() || [];
    const seen = new Set();
    return sampled.filter(p => !seen.has(p.index) && seen.add(p.index))
      .sort((a,b) => a.index-b.index)
      .map((p,i,all) => ({id:p.index,name:window.couchJoinstick?.label(p.index) || 'Phone '+(i+1),roles:roleList(i,all.length)}));
  }
  const buzz = (id,pattern) => { if (id!==null && id!==undefined) try { window.couchJoinstick?.haptic?.(id,pattern); } catch {} };
  const nameOf = id => players.find(p=>p.id===id)?.name || 'CPU crew';
  const stats = id => (state.stats[id] ||= {fixes:0,reads:0,wrong:0,actions:0});
  function fresh() {
    return {phase:'lobby',time:duration,bank:1200,joy:85,power:90,queue:24,staff:4,level:0,
      resolved:0,failed:0,total:0,earnings:0,incidents:[],upgrades:[false,false,false],
      news:'All systems nominal. Somehow.',nextIncident:12,incidentNo:0,loan:false,boost:0,
      log:[],score:0,stats:{},names:{},cpu:false,wrong:0};
  }
  state = fresh();
  function note(line) {
    state.news = line;
    state.log.unshift(line);
    state.log.length = Math.min(state.log.length,8);
  }
  function start() {
    state = fresh();
    state.phase = 'running';
    state.level = 1;
    state.cpu = players.length===0;
    recentIds = [];
    actionsAt.clear();
    lastTick = performance.now();
    $('start-overlay').hidden = true;
    $('end-overlay').hidden = true;
    note(state.cpu?'DEMO SHIFT: a CPU crew is running the pier. Join from your phones to take over.':'The gates are open. Your fixes are on someone else\'s phone. Talk to each other!');
    render();
  }
  // The procedure for a step goes to someone who is NOT in the acting department.
  function assignStep(issue) {
    const [role,answer] = issue.tasks[issue.stage];
    const load = id => state.incidents.filter(e=>e!==issue && e.brief===id).length;
    const others = players.filter(p=>!p.roles.includes(role));
    const pool = others.length ? others : players;
    const least = Math.min(...pool.map(p=>load(p.id)));
    const pick = shuffle(pool.filter(p=>load(p.id)===least))[0];
    issue.brief = pick ? pick.id : null;
    const decoys = shuffle([...procedurePool[role]].filter(x=>x!==answer)).slice(0,3);
    issue.options = shuffle([answer,...decoys]);
    issue.cpuAt = null;
    buzz(issue.brief,[40,60,40]);
    for (const p of players) if (p.roles.includes(role) && p.id!==issue.brief) buzz(p.id,60);
  }
  function finish() {
    if(state.phase!=='running')return;
    state.phase='final';
    const score=Math.max(0,Math.round(state.earnings*.25+state.bank*.2+state.joy*15+state.resolved*180-state.failed*300-state.wrong*40));
    state.score=score;
    const ending = state.joy < 30 ? 'A memorable disaster.' : state.failed > 6 ? 'Barely holding together.' : state.joy > 72 ? 'An unlikely triumph.' : 'The pier survived.';
    $('ending').textContent = ending;
    $('final-score').textContent = score.toLocaleString();
    $('final-grade').textContent = grade();
    $('summary').innerHTML = [
      [money(state.bank),'in the bank'],[state.resolved,'emergencies fixed'],[state.failed,'got away'],[state.wrong,'wrong fixes']
    ].map(([v,l])=>'<div><strong>'+clean(v)+'</strong><span>'+clean(l)+'</span></div>').join('');
    $('awards').innerHTML = awards().map(a=>'<li><span>'+clean(a[0])+'</span><strong>'+clean(a[1])+'</strong><small>'+clean(a[2])+'</small></li>').join('');
    $('end-overlay').hidden=false;
    note('Shift complete. '+state.resolved+' emergencies handled. Time for a very long nap.');
    sound('win');
  }
  function awards() {
    const rows = Object.entries(state.stats).map(([id,s])=>({name:state.names[id]||'CPU crew',...s}));
    if (!rows.length) return [['CPU CREW','The robots','Join with your phones to beat their score.']];
    const best = (key, min=1) => rows.filter(r=>r[key]>=min).sort((a,b)=>b[key]-a[key])[0];
    const list = [];
    const hands = best('fixes'); if (hands) list.push(['STEADY HANDS',hands.name,plural(hands.fixes,'fix','fixes')+' carried out']);
    const voice = best('reads'); if (voice) list.push(['LOUDEST MANUAL',voice.name,plural(voice.reads,'procedure')+' read out']);
    const boss = best('actions'); if (boss) list.push(['BUSIEST DESK',boss.name,plural(boss.actions,'department call')]);
    const oops = best('wrong'); if (oops) list.push(['CREATIVE INTERPRETATION',oops.name,plural(oops.wrong,'wrong button')+', all with confidence']);
    return list.length ? list : [['QUIET SHIFT','Everyone','Nobody touched anything. Bold.']];
  }
  function grade(){return state.joy>=85?'A':state.joy>=70?'B':state.joy>=50?'C':state.joy>=30?'D':'F';}
  function incident() {
    if (state.incidents.length >= 3) return;
    const pool=events.map((_,i)=>i).filter(i=>!recentIds.includes(i));
    const id=pool[Math.floor(Math.random()*pool.length)] ?? 0;
    recentIds.push(id); if (recentIds.length>12) recentIds.shift();
    const event=events[id], issue={...event,id:++seq,stage:0,remaining:event.time,initial:event.time};
    assignStep(issue);
    state.incidents.push(issue);
    state.total++;
    state.power=clamp(state.power-(event.damage.power||0),0,100);
    state.joy=clamp(state.joy-(event.damage.joy||0),0,100);
    state.queue=clamp(state.queue+(event.damage.queue||0),0,160);
    note('URGENT: '+event.title);
    sound('alarm');
  }
  function resolveIssue(index,issueId,choice) {
    const issue=state.incidents.find(e=>e.id === issueId);
    if (!issue) return false;
    const [role,answer]=issue.tasks[issue.stage];
    if (index!==null && !players.find(p=>p.id===index)?.roles.includes(role)) return false;
    if (!Number.isInteger(choice) || choice<0 || choice>=issue.options.length) return false;
    if (issue.options[choice]!==answer) {
      issue.remaining=Math.max(1,issue.remaining-wrongPenalty);
      state.joy=clamp(state.joy-2,0,100);
      state.wrong++;
      if(index!==null)stats(index).wrong++;
      note(index===null?'CPU crew fumbled: "'+issue.options[choice]+'" was not the fix.':'WRONG FIX: '+nameOf(index)+' tried "'+issue.options[choice]+'". Ask '+(issue.brief===index?'the manual':nameOf(issue.brief))+' again!');
      sound('alarm');
      return true;
    }
    if(index!==null)stats(index).fixes++;
    if(issue.brief!==null&&issue.brief!==undefined)stats(issue.brief).reads++;
    issue.stage++;
    sound('tap');
    if(issue.stage===issue.tasks.length) {
      state.incidents=state.incidents.filter(e=>e!==issue);
      state.bank+=130+Math.round(issue.remaining)*2;
      state.resolved++;
      state.joy=clamp(state.joy+5,0,100);
      note('FIXED: '+issue.title+' · crews earned an emergency bonus.');
      sound('win');
    } else {
      assignStep(issue);
      note('HANDOFF: '+issue.title+' → '+roleName(issue.tasks[issue.stage][0]).toUpperCase()+(issue.brief!=null?' · procedure on '+nameOf(issue.brief)+'\'s phone':''));
    }
    return true;
  }
  function act(index,data) {
    if (!data || typeof data!=='object') return;
    const me=players.find(p=>p.id===index); if (!me) return;
    if ((data.action==='start'&&state.phase==='lobby')||(data.action==='rematch'&&state.phase==='final')) {start();return;}
    if (state.phase!=='running') return;
    const now=performance.now();
    if (now-(actionsAt.get(index)||0)<300) return;
    if(data.action==='resolve') {
      if(!Number.isSafeInteger(data.issue)) return;
      actionsAt.set(index,now);
      if(resolveIssue(index,data.issue,Number(data.choice)))render();
      return;
    }
    const action=String(data.action||'');
    if(!Object.hasOwn(actionRoles,action)||!me.roles.includes(actionRoles[action])) return;
    const message=departmentAction(action);
    if(message){actionsAt.set(index,now);stats(index).actions++;note(message);sound('tap');render();}
  }
  function departmentAction(action){
    switch(action) {
      case 'gate':
        if (state.queue>=5){state.queue=clamp(state.queue-14,0,160);state.joy=clamp(state.joy+2,0,100);return 'Operations opened another entry lane.';}break;
      case 'hire':
        if(state.bank>=170 && state.staff<12){state.bank-=170;state.staff++;return 'A new seasonal worker joined the chaos.';}break;
      case 'reroute':
        if(state.queue>=8){state.queue=clamp(state.queue-19,0,160);state.joy=clamp(state.joy+1,0,100);return 'Operations redirected the guest line.';}break;
      case 'grid':
        if(state.bank>=75){state.bank-=75;state.power=clamp(state.power+23,0,100);return 'Engineering brought the auxiliary generator online.';}break;
      case 'maintain':
        if(state.bank>=45){state.bank-=45;state.power=clamp(state.power+11,0,100);state.joy=clamp(state.joy+1,0,100);return 'Routine maintenance headed off a future breakdown.';}break;
      case 'upgrade':
        if(state.level>=1 && state.level<=3 && state.bank>=costs[state.level-1]){
          state.bank-=costs[state.level-1];
          state.upgrades[state.level-1]=true;const built=upgrades[state.level-1];state.level++;return 'UPGRADE BUILT: '+built;
        }break;
      case 'loan':
        if(!state.loan){state.loan=true;state.bank+=500;state.joy=clamp(state.joy-8,0,100);return 'Finance approved a very suspicious emergency loan.';}break;
      case 'show':
        if(state.bank>=65){state.bank-=65;state.joy=clamp(state.joy+11,0,100);state.queue=clamp(state.queue+4,0,160);return 'The surprise boardwalk show delighted the crowd.';}break;
      case 'soothe':
        if(state.bank>=35){state.bank-=35;state.joy=clamp(state.joy+7,0,100);return 'Free lemonade successfully distracted angry guests.';}break;
    }
    return '';
  }
  // A CPU crew runs the pier when no phones are connected, so the screen is never idle.
  function cpuStep(now){
    for(const issue of state.incidents){
      if(issue.cpuAt===null)issue.cpuAt=now+4000+Math.random()*5000;
      if(now<issue.cpuAt)continue;
      const answer=issue.tasks[issue.stage][1];
      const right=Math.random()<.85;
      const choice=right?issue.options.indexOf(answer):issue.options.findIndex(x=>x!==answer);
      resolveIssue(null,issue.id,choice);
      issue.cpuAt=null;
      return;
    }
    if(now<cpuActAt)return;
    cpuActAt=now+2600+Math.random()*1800;
    const capacity=45+(state.upgrades[0]?25:0)+(state.upgrades[2]?22:0);
    const pick=state.power<45?'grid':state.queue>capacity*.8?'reroute':state.joy<65?'soothe':
      (state.level<=3&&state.bank>costs[state.level-1]+200)?'upgrade':state.staff<7&&state.bank>500?'hire':state.power<75?'maintain':'';
    const message=pick&&departmentAction(pick);
    if(message)note('CPU · '+message);
  }
  function step(elapsed,now) {
    if(state.phase!=='running')return;
    for(const p of players)state.names[p.id]=p.name;
    if(players.length===0)cpuStep(now);
    else for(const issue of state.incidents)if(issue.brief!==null&&!players.some(p=>p.id===issue.brief))assignStep(issue);
    for(const issue of state.incidents)if(issue.brief===null&&players.length)assignStep(issue);
    state.time=Math.max(0,state.time-elapsed);
    const difficulty=1+(duration-state.time)/duration;
    const capacity=45+(state.upgrades[0]?25:0)+(state.upgrades[2]?22:0);
    const actualGuests=Math.max(0,Math.min(capacity,state.queue+12));
    const earning=Math.round((4+actualGuests*.36+(state.upgrades[0]?5:0))*clamp(state.power/100,.25,1)*clamp(state.joy/100,.3,1));
    state.bank+=earning*elapsed;
    state.earnings+=earning*elapsed;
    state.queue=clamp(state.queue+(2.4*difficulty-state.staff*.24-(state.upgrades[2]?1.6:0))*elapsed,0,160);
    state.power=clamp(state.power-(.7*difficulty-(state.upgrades[1]?.32:0))*elapsed,0,100);
    state.joy=clamp(state.joy+(.04-(state.queue>capacity?.5:0)-(state.power<25?.7:0)-state.incidents.length*.16)*elapsed,0,100);
    if(state.time <= duration-state.nextIncident) {
      incident();
      state.nextIncident+=Math.max(17,31-8*(duration-state.time)/duration);
    }
    for (const issue of [...state.incidents]) {
      issue.remaining-=elapsed;
      if(issue.remaining<=0){
        state.incidents=state.incidents.filter(e=>e!==issue);
        state.failed++;
        state.joy=clamp(state.joy-9,0,100);
        state.bank=Math.max(0,state.bank-100);
        note('UNRESOLVED: '+issue.title+'. The reviews are brutal.');
        sound('alarm');
      }
    }
    if(state.bank<=0) state.joy=clamp(state.joy-.18*elapsed,0,100);
    if(state.joy<10){finish();return;}
    if(state.time<=0)finish();
  }
  let audio;
  function sound(type) {
    try{
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume();
      const f={tap:410,win:620,alarm:220}[type];const o=audio.createOscillator(),g=audio.createGain();
      o.type=type==='alarm'?'sawtooth':'sine';o.frequency.setValueAtTime(f,audio.currentTime);
      if(type==='win')o.frequency.exponentialRampToValueAtTime(960,audio.currentTime+.16);
      g.gain.setValueAtTime(.0001,audio.currentTime);g.gain.exponentialRampToValueAtTime(.025,audio.currentTime+.015);
      g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.22);o.connect(g).connect(audio.destination);
      o.start();o.stop(audio.currentTime+.24);
    }catch{}
  }
  function describe(){
    const byPlayer={};
    for(const p of players){
      const issues=state.incidents.map(e=>{
        const [role,answer]=e.tasks[e.stage];
        const mine=p.roles.includes(role);
        return {id:e.id,title:e.title,remaining:Math.ceil(e.remaining),stage:e.stage+1,total:e.tasks.length,
          role:roleName(role),mine,
          doers:players.filter(x=>x.roles.includes(role)).map(x=>x.name),
          holder:e.brief===p.id?'you':nameOf(e.brief),
          brief:e.brief===p.id?answer:null,
          options:mine?e.options:null};
      });
      byPlayer[p.id]={
        phase:state.phase,player:p.name,roles:p.roles.map(id=>roles.find(r=>r.id===id)),
        cash:Math.round(state.bank),power:Math.round(state.power),joy:Math.round(state.joy),
        queue:Math.round(state.queue),staff:state.staff,level:state.level,
        upgrade:state.level<=3?{title:upgrades[state.level-1],cost:costs[state.level-1]}:null,
        loan:state.loan,remaining:Math.ceil(state.time),issues,
        result:state.phase==='final'?{score:state.score,grade:grade(),fixes:stats(p.id).fixes,reads:stats(p.id).reads,wrong:stats(p.id).wrong}:null,
        hint:state.phase==='running'?'Your fixes show up on someone else\'s phone. Shout what you have!':state.news,
      };
    }
    return byPlayer;
  }
  function render(){
    const time=Math.ceil(state.time);
    $('clock').textContent=String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0');
    $('phase-pill').textContent=state.phase==='lobby'?'PRE-SHIFT BRIEFING':state.phase==='final'?'SHIFT COMPLETE':state.cpu&&!players.length?'CPU DEMO SHIFT':'THE PIER IS OPEN';
    $('money').textContent=money(state.bank);
    $('income').textContent=state.phase==='running'?'Guests are funding the operation':'Open the gates to earn revenue';
    $('joy').textContent=Math.round(state.joy)+'%';$('joy-bar').style.width=state.joy+'%';
    $('power').textContent=Math.round(state.power)+'%';$('power-bar').style.width=state.power+'%';
    $('queue').textContent=Math.round(state.queue);
    $('capacity').textContent='Comfortable capacity: '+(45+(state.upgrades[0]?25:0)+(state.upgrades[2]?22:0));
    $('reputation').textContent=grade();
    $('incidents-count').textContent=state.resolved+' incidents resolved';
    $('staff').textContent=state.staff+' STAFF ON DUTY';
    $('level').textContent='LEVEL '+String(state.level||1).padStart(2,'0');
    $('ticker').textContent=state.news;
    $('alert-count').textContent=state.incidents.length?state.incidents.length+' ACTIVE':'ALL CLEAR';
    document.body.dataset.failure=String(state.incidents.length>0);
    for(let i=0;i<3;i++)$('zone-'+i).classList.toggle('alert',state.incidents.some(e=>e.zone===i));
    const issueHtml=state.incidents.map(issue=>{
      const role=roleName(issue.tasks[issue.stage][0]);
      const holder=issue.brief===null?'the CPU crew\'s':issue.brief===undefined?'nobody\'s':nameOf(issue.brief)+'\'s';
      return '<article class="issue" data-id="'+issue.id+'"><h3>'+clean(issue.title)+'</h3><p>'+clean(issue.text)+'</p><p class="resolve">STEP '+(issue.stage+1)+'/'+issue.tasks.length+' · '+clean(role.toUpperCase())+' must act</p><p class="holder">The fix is on <b>'+clean(holder)+' phone</b></p><div class="window"><i></i></div></article>';
    }).join('')||'<div class="empty"><strong>No active emergencies</strong><p>Enjoy the silence. It won\'t last.</p></div>';
    if(issueHtml!==lastIssueHtml){$('issues').innerHTML=issueHtml;lastIssueHtml=issueHtml;}
    for(const issue of state.incidents){
      const node=$('issues').querySelector('[data-id="'+issue.id+'"]');if(!node)continue;
      const pct=clamp(issue.remaining/issue.initial*100,0,100);
      node.querySelector('.window i').style.width=pct.toFixed(1)+'%';
      node.classList.toggle('hurry',pct<30);
    }
    $('roster').innerHTML=players.length?players.map(p=>{const s=state.stats[p.id];return '<div class="role"><span>'+p.roles.map(r=>clean(roleName(r))).join(' / ')+'</span><strong>'+clean(p.name)+'</strong>'+(s?'<small>'+s.fixes+' fixed · '+s.reads+' read out</small>':'')+'</div>';}).join(''):'<div class="empty"><p>'+(state.phase==='running'?'A CPU crew is covering every department. Join from the lobby to take over.':'Join from the Couch Party lobby on your phones to claim a department.')+'</p></div>';
    $('log').replaceChildren(...(state.log.length?state.log:['The pier is preparing to open.']).map(line=>{const li=document.createElement('li');li.textContent=line;return li}));
    renderSeats();
  }
  function renderSeats(){
    if($('start-overlay').hidden)return;
    const seats=[];
    for(let i=0;i<Math.max(4,players.length);i++){
      const p=players[i];
      seats.push(p?'<li class="seat filled"><b>'+clean(p.name)+'</b><span>'+p.roles.map(r=>clean(roleName(r))).join(' + ')+'</span></li>':
        '<li class="seat"><b>Open seat</b><span>'+(i<3?'Join from the lobby':'Optional')+'</span></li>');
    }
    const invite=window.couchJoinstick?.invite?.();
    $('invite').hidden=!invite?.code;
    if(invite?.code){
      $('invite-code').textContent=invite.code;
      if(invite.qrImage&&$('invite-qr').getAttribute('src')!==invite.qrImage)$('invite-qr').src=invite.qrImage;
      $('invite-qr').hidden=!invite.qrImage;
    }
    const html=seats.join('');
    if($('seats').innerHTML!==html)$('seats').innerHTML=html;
    $('players-ready').textContent=players.length?players.length+' phone'+(players.length===1?'':'s')+' connected. Departments are assigned automatically.'
      :'No phones yet. Join from the Couch Party lobby, or watch a CPU crew run a demo shift.';
    $('start').textContent=players.length?'OPEN THE GATES':'WATCH A CPU DEMO';
  }
  function tick(now){
    const delta=Math.min(2,(now-lastTick)/1000);lastTick=now;
    const nextRoster=getRoster();
    if(JSON.stringify(nextRoster)!==JSON.stringify(players))players=nextRoster;
    if(state.phase==='running')step(delta,now);
    if(now-refreshAt>250){render();refreshAt=now;}
    requestAnimationFrame(tick);
  }
  $('start').addEventListener('click',start);
  $('again').addEventListener('click',start);
  $('fullscreen').addEventListener('click',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());
  document.querySelector('.end-actions a')?.addEventListener('click',event=>{
    if(!window.couchJoinstick?.backToLobby)return;
    event.preventDefault();window.couchJoinstick.backToLobby();
  });
  window.couchJoinstick?.describe(describe);
  window.couchJoinstick?.onStudioMessage((index,packet)=>act(index,packet));
  render();
  requestAnimationFrame(tick);
})();
