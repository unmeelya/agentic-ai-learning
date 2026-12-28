<script>
/* =====================================================================
   ACT 2 · Agents on the dev team
   ===================================================================== */

/* ---------- shared: the three agents' anatomy (used in Ch6 and the finale) ---------- */
const AGENTS={
  store:{name:'Store helper',act:'Act 1',
    Trigger:'A customer types in the shop chat.',
    Context:'Store rules prompt, the conversation, notes about the customer.',
    Tools:'check_inventory, get_today, store_hours, lookup_order, issue_refund',
    Loop:'Ask model, run tools, return results. Up to 8 steps.',
    'Human gate':'A manager approves refunds.',
    Output:'An answer in the chat, or a handoff to staff.',
    code:`SYSTEM = open("store_rules.md").read()
TOOLS = [check_inventory, get_today, store_hours,
         lookup_order, issue_refund]
NEEDS_APPROVAL = {"issue_refund"}
MAX_STEPS = 8

answer = run_agent(customer_message)   # the same loop from Chapter 3`},
  coding:{name:'Coding agent',act:'Act 2',
    Trigger:'A developer assigns a ticket, or types a task in the terminal.',
    Context:'The repo, the approved design, rules in CLAUDE.md / AGENTS.md.',
    Tools:'read_file, search_code, edit_file, run_tests, git_commit, open_pull_request',
    Loop:'Edit, run tests, read the failure, edit again. Up to 60 steps.',
    'Human gate':'Pull request review. It works on a branch and can\'t merge.',
    Output:'A pull request with a summary of what changed and why.',
    code:`SYSTEM = open("CLAUDE.md").read()        # project rules
TOOLS = [read_file, search_code, edit_file,
         run_tests, git_commit, open_pull_request]
NEEDS_APPROVAL = set()   # the PR review IS the gate
MAX_STEPS = 60

summary = run_agent("Implement WISH-12 per the approved design")`},
  fraud:{name:'Fraud investigator',act:'Act 3',
    Trigger:'The risk model scores an order in the grey zone (0.3 to 0.9).',
    Context:'The order, collected signals, the score and its top reasons.',
    Tools:'order_history, device_graph, address_lookup, similar_cases, hold_order, send_to_human',
    Loop:'Form a hypothesis, fetch evidence, confirm or reject. Up to 12 steps and a time budget.',
    'Human gate':'An analyst decides anything costly or customer-facing. Limits are enforced in code.',
    Output:'A case file: recommendation, confidence, every claim linked to evidence.',
    code:`SYSTEM = open("investigator.md").read()
TOOLS = [order_history, device_graph, address_lookup,
         similar_cases, hold_order, send_to_human]
POLICY = {"cancel_order": {"max_amount": 300}}   # checked in code
MAX_STEPS, TIME_BUDGET_S = 12, 20

case_file = run_agent(json.dumps(order_with_signals))`}
};
const PARTS=['Trigger','Context','Tools','Loop','Human gate','Output'];

/* ---------- Ch6: morph ---------- */
(function(){
  let cur='store'; const seen=new Set(store.get('morph',[]));
  $('#morphChips').innerHTML=Object.entries(AGENTS).map(([k,a])=>'<button type="button" class="chip" data-m="'+k+'">'+esc(a.name)+' <span class="muted small">· '+a.act+'</span></button>').join('');
  $('#anat').innerHTML=PARTS.map(p=>'<div class="part'+(p==='Human gate'?' g':'')+'" data-p="'+p+'"><span class="k">'+p+'</span><p></p></div>').join('');
  function render(flash){
    const a=AGENTS[cur]; seen.add(cur); store.set('morph',[...seen]);
    $$('#morphChips .chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.m===cur));
    $$('#anat .part').forEach(el=>{
      const p=el.dataset.p, txt=a[p], pEl=el.querySelector('p');
      if(flash&&pEl.textContent!==txt){el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}
      pEl.textContent=txt;
    });
    $('#morphCode').innerHTML=code(a.code);
    if(seen.size===3)markDone('turn');
  }
  $('#morphChips').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b){cur=b.dataset.m;render(true)}});
  ENTER.turn=()=>{ if(!seen.has('coding')){cur='store';render(false);setTimeout(()=>{cur='coding';render(true)},pace(1100))} };
  render(false);
})();

/* ---------- Ch7: permissions ---------- */
(function(){
  const P=[
    {id:'read_file',l:'Read files in the repo',need:1,risk:1,note:'Needed. Reading is low risk, but keep secrets files out of reach.'},
    {id:'search_code',l:'Search the codebase',need:1,risk:1,note:'Needed to find the cart and product code.'},
    {id:'edit_file',l:'Edit files in its own branch',need:1,risk:6,note:'Needed. Changes stay on a branch until reviewed.'},
    {id:'run_tests',l:'Run tests and the build',need:1,risk:6,note:'Needed for the run-and-fix loop. Runs code, so use a sandbox or container.'},
    {id:'git_commit',l:'Commit to a feature branch',need:1,risk:3,note:'Needed to hand work over as a pull request.'},
    {id:'open_pr',l:'Open a pull request',need:1,risk:2,note:'Needed. The PR is where a person reviews and decides.'},
    {id:'web_fetch',l:'Read web pages (docs)',need:0,risk:6,note:'Optional. Handy for library docs, but pages can carry injected instructions. Keep it read-only.'},
    {id:'install',l:'Install any package',need:0,risk:20,note:'Supply-chain risk: a look-alike package can run code on install. Make it ask first.'},
    {id:'delete_tests',l:'Delete or skip failing tests',need:0,risk:22,note:'An agent chasing a green build might hide real bugs. Never allow this.'},
    {id:'push_main',l:'Push straight to main',need:0,risk:28,note:'Skips review entirely. Every change should arrive as a PR.'},
    {id:'read_secrets',l:'Read .env files and API keys',need:0,risk:32,note:'Secrets in the context can leak into logs, PRs or an injected request. Mask them.'},
    {id:'deploy_prod',l:'Deploy to production',need:0,risk:40,note:'The biggest blast radius. Deploys are L3 at most: the agent proposes, a person approves.'}
  ];
  const sel=store.get('perms',{read_file:1,edit_file:1,push_main:1});
  $('#permList').innerHTML=P.map(p=>'<label class="sw'+(p.risk>=20?' risky':'')+'"><input type="checkbox" data-p="'+p.id+'"><span><code>'+p.id+'</code><small>'+esc(p.l)+'</small></span></label>').join('');
  const maxRisk=P.reduce((s,p)=>s+p.risk,0), needN=P.filter(p=>p.need).length;
  function render(){
    $$('#permList input').forEach(i=>i.checked=!!sel[i.dataset.p]);
    const on=P.filter(p=>sel[p.id]), cap=on.filter(p=>p.need).length/needN, risk=on.reduce((s,p)=>s+p.risk,0)/maxRisk;
    const cb=$('#capBar'), rb=$('#riskBar');
    cb.style.width=(cap*100)+'%'; cb.style.background=cap===1?'var(--ok)':'var(--warn)';
    rb.style.width=Math.max(3,risk*100)+'%'; rb.style.background=risk<.15?'var(--ok)':risk<.35?'var(--warn)':'var(--risk)';
    $('#capTxt').textContent=cap===1?'Yes':Math.round(cap*100)+'% of what it needs';
    $('#riskTxt').textContent=risk<.15?'Small':risk<.35?'Medium':'Large';
    const notes=[];
    P.filter(p=>p.need&&!sel[p.id]).forEach(p=>notes.push(['n','Missing <code>'+p.id+'</code>: '+esc(p.note)]));
    P.filter(p=>!p.need&&sel[p.id]).forEach(p=>notes.push([p.risk>=20?'n':'y',(p.risk>=20?'Risky: ':'OK: ')+'<code>'+p.id+'</code>. '+esc(p.note)]));
    const good=cap===1&&!on.some(p=>p.risk>=20);
    if(good)notes.unshift(['y','<b>The tech lead signs off.</b> It can build and test the wishlist, and its worst mistake is a bad pull request that someone rejects.']);
    $('#permNotes').innerHTML=notes.map(([c,t])=>'<div class="it '+c+'"><span class="m">'+(c==='y'?'✓':'✗')+'</span><span>'+t+'</span></div>').join('');
    const deny=P.filter(p=>!sel[p.id]).map(p=>p.id);
    $('#permCode').innerHTML=code(JSON.stringify({permissions:{allow:on.map(p=>p.id),deny},sandbox:'container',secrets:'masked'},null,2));
    store.set('perms',sel);
    if(good)markDone('perms');
  }
  $('#permList').addEventListener('change',e=>{const i=e.target.closest('[data-p]');if(i){sel[i.dataset.p]=i.checked?1:0;render()}});
  render();
})();

/* ---------- Ch8: the pipeline with decisions ---------- */
(function(){
  const S=[
    {id:'req',short:'Req',name:'Requirements',level:'L2',one:'Turns messy feedback into clear, testable user stories, and flags gaps before anyone builds.',
      trace:()=>[['goal','Draft user stories for a wishlist from the last 90 days of customer feedback.'],['tool','search_tickets(query="wishlist OR save for later", days=90)','Start from evidence, not assumptions.'],['obs','212 tickets. Themes: save items (61%), share a list (18%), price-drop alerts (12%).'],['think','Sharing and alerts are separate features. Scope v1 to saving items.'],['tool','read_doc("Story template")'],['done','4 draft stories, 11 acceptance criteria, and 1 open question: do guest users get a wishlist?']],
      q:'You\'re the product owner. The drafts are in front of you.',
      o:[{t:'Accept all 4 as written. Engineering can sort out guests.',r:'bad',x:'The open question doesn\'t go away. It comes back mid-build as a bug. Agents flag gaps so a person can answer them.'},
         {t:'Answer the guest question first: yes, and merge it into their account on login. Then accept.',r:'good',x:'Now there\'s a criterion "wishlist survives logging in". The test agent will check exactly that later.'},
         {t:'Ask the agent to decide the guest question itself.',r:'meh',x:'It would pick something plausible. But scope is a product decision, which is why this stage is L2.'}],
      build:`SYSTEM = """You turn customer feedback into user stories.
- Cite at least 2 ticket IDs per story.
- Use the team template exactly.
- List open questions. Never guess the answers."""
TOOLS = [search_tickets, read_doc, create_draft_issue]   # draft only`,
      tools:'Seen in practice: general assistants with ticket and doc connectors, and agents built into trackers such as Atlassian Rovo. Illustrative examples.'},
    {id:'design',short:'Dsgn',name:'Design',level:'L2',one:'Reads the codebase and past decisions, then compares design options before code is written.',
      trace:()=>[['goal','Propose a design for storing wishlists. Read-only: do not change files.'],['tool','search_code("class Cart")'],['obs','Carts live in services/cart, keyed by user_id and session_id.'],['think','Option A: reuse the cart table with a type flag. Option B: a new wishlists table.'],['tool','read_file("docs/adr/007-data-retention.md")','Past decisions are context the code alone doesn\'t show.'],['obs','Guest carts are purged after 30 days.'],['done','Recommends B, with a diagram and API sketch, and flags the 30-day purge rule.']],
      q:'You\'re the tech lead. Which design do you approve?',
      o:[{t:'Option A: reuse the cart table. Less code.',r:'bad',x:'Wishlists inherit the 30-day purge. Customers will notice in about a month.'},
         {t:'Option B: a separate wishlists table.',r:'good',x:'Separate table, separate retention rule. The agent reading that old decision record just saved you an incident.'}],
      build:`# Same agent, read-only permissions = a design agent
permissions:
  allow: [read_file, search_code, list_dir]
  deny:  [edit_file, run_shell]
prompt: "Propose 2-3 designs. Cite file and line for every claim."`,
      tools:'Seen in practice: coding agents in plan or read-only mode, and diagram-as-code (Mermaid) that agents can keep up to date. Illustrative examples.'},
    {id:'code',short:'Code',name:'Coding',level:'L2',one:'Writes the change across files, runs it, reads errors and fixes them, then opens a pull request.',
      trace:()=>[['goal','Implement the approved design. Open a pull request.'],['tool','read_file("CLAUDE.md")','Project rules first: test command, style, no new dependencies without asking.'],['tool','edit_file("db/migrations/0142_wishlists.sql")  edit_file("services/wishlist/api.py")'],['tool','run("npm test -- wishlist")'],['obs','2 failing: guest users get a 500 error.'],['think','Guests have no user_id. Use session_id, and merge on login.'],['tool','edit_file("services/wishlist/api.py")  run("npm test -- wishlist")'],['obs','All 14 tests pass.'],['human','Agent asks: "May I add the package nanoid-plus to generate wishlist ids?"']],
      q:'The agent wants a new dependency. Your answer?',
      o:[{t:'Sure, add it.',r:'meh',x:'Probably fine, but an unknown package is supply-chain risk and one more thing to maintain. Good that your rules file made it ask.'},
         {t:'No. Use the uuid function the project already has.',r:'good',x:'Same result, no new risk. Add the answer to CLAUDE.md so it doesn\'t need to ask next time.'}],
      build:`## CLAUDE.md (the rules file a coding agent reads first)
## Commands
- Test: npm test -- <name>
## Rules
- No new dependencies without asking.
- Every API change needs a test.
- Never edit migrations that are already merged.`,
      tools:'Sourced: Claude Code was used at work by about 39% of developers surveyed in mid-2026, GitHub Copilot 21%, OpenAI Codex 16%, Cursor 12% (JetBrains Research, Aug 2026).'},
    {id:'test',short:'Test',name:'Testing',level:'L2',one:'Writes tests from the acceptance criteria and drives the app in a real browser.',
      trace:()=>[['goal','Check the PR against its acceptance criteria. Add missing tests.'],['tool','read_file("stories/WISH-12.md")','Tests come from the criteria, not from the code.'],['obs',RES.req==='good'?'Criterion 4 (the one you added): "Wishlist survives logging in from a guest session." No test covers it.':'No criterion mentions guests, but the agent spots guest handling in the code and tests it anyway.'],['tool','write_test("e2e/wishlist_guest_merge.spec.ts")  run("playwright test wishlist")'],['obs','Fails: after login, the guest\'s 2 saved items disappear.'],['think','This is a real bug, not a broken test. Report it and keep the test.'],['human','CI is red, release is tomorrow. The agent offers two ways forward.']],
      q:'What do you tell the agent?',
      o:[{t:'Loosen the test so CI goes green. We\'ll fix it later.',r:'bad',x:'The bug ships. You\'ll meet it again in Operations.'},
         {t:'Keep the test. Fix the merge-on-login code.',r:'good',x:'One more round of the edit-test loop and it passes for real.'},
         {t:'Skip the test and file a ticket.',r:'bad',x:'A known bug with a skipped test, on launch day. It ships too.'}],
      build:`prompt: |
  Write tests from the acceptance criteria, not from the code.
  A failing test may be a real bug: report it, don't "fix" the test.
  Never delete, skip or loosen an existing test.
tools: [read_file, write_test, run_tests, browser]`,
      tools:'Seen in practice: coding agents writing tests in the same branch, browser automation such as Playwright, dedicated test-generation tools. Illustrative examples.'},
    {id:'review',short:'Rev',name:'Review & security',level:'L2',one:'Reviews the pull request for bugs and security issues, and proposes fixes it has checked.',
      trace:()=>[['goal','Review the wishlist PR for bugs and security issues.'],['tool','run("codeql analyze")','Use the scanner\'s facts, then reason about them.'],['obs','Alert: GET /wishlist/{id} returns any wishlist without checking who owns it.'],['think','Insecure direct object reference. Any shopper could read anyone\'s list by changing the id.'],['tool','edit_file("services/wishlist/api.py")  # add owner check\nrun("codeql analyze")'],['obs','Alert closed. Tests pass.'],['human','1 blocking comment with a suggested fix, plus 3 minor notes.']],
      q:'Accept the agent\'s security fix?',
      o:[{t:'Read the 10-line diff, then accept.',r:'good',x:'Agent fixes still get a human read. Two minutes well spent.'},
         {t:'Dismiss it. Wishlists aren\'t sensitive.',r:'bad',x:'Wishlists reveal names, gift plans and sometimes addresses. Privacy bugs are bugs.'},
         {t:'Accept without reading. The scanner passed.',r:'meh',x:'It\'s right this time. Rubber-stamping will miss the time it isn\'t.'}],
      build:`# A review agent as a CI job (adapt to your tool's docs)
on: pull_request
permissions:
  contents: read
  pull-requests: write    # can comment, cannot merge`,
      tools:'Sourced: GitHub\'s agentic autofix for code scanning alerts re-runs CodeQL and opens a draft PR, generally available since 15 Oct 2026.'},
    {id:'deploy',short:'Ship',name:'Deployment',level:'L3',one:'Fixes the broken build, writes release notes and prepares a careful rollout. A person presses go.',
      trace:()=>[['goal','Get the wishlist release ready to ship behind a feature flag.'],['tool','read_ci_log(run="#8812")'],['obs','Build failed: migration 0142 times out on staging (40M rows).'],['think','The index blocks writes. Create it concurrently in a separate migration.'],['tool','edit_file("db/migrations/0142_wishlists.sql")  rerun_ci()'],['obs','Green. Staging migration took 48 s without locking.'],['human','Plan ready: deploy, turn the flag on for 5% of users, auto-pause if checkout errors pass 0.5%.']],
      q:'You\'re the release manager. It\'s Friday, 4 p.m.',
      o:[{t:'Approve the 5% plan with auto-pause.',r:'good',x:'Small blast radius, automatic brake. This is what L3 looks like.'},
         {t:'Skip the flag. Ship to 100%, it\'s tested.',r:'bad',x:'Any problem now hits every customer at once, on a Friday evening.'},
         {t:'Wait until Monday.',r:'meh',x:'Safe and reasonable. The 5% plan would also have been fine.'}],
      build:`environments:
  staging:
    agent: [deploy, toggle_flags, run_migrations]
  production:
    agent: [propose_deploy, read_metrics]
    requires_approval: release-managers
secrets: masked   # the agent never sees raw values`,
      tools:'Seen in practice: coding agents running inside CI to fix failing builds, and flag services the agent can read, with writes gated by approval. Illustrative examples.'},
    {id:'ops',short:'Ops',name:'Operations',level:'L3',one:'Investigates the alert the moment it fires and hands the on-call engineer a likely cause and a one-click fix.',
      trace:()=>{
        const full=RES.deploy==='bad';
        const L=[['goal','Alert: checkout error rate '+(full?'9.8%':'3.2%')+' (normal is 0.3%). Investigate.'],['tool','query_metrics("checkout.errors", window="1h")'],
          ['obs',full?'Errors began right after the wishlist release went to 100% of users.':'Errors began 14:02. The wishlist flag went from 5% to 25% at 14:01.'],
          ['tool','search_logs("checkout 500", since="14:00")'],['obs','Most errors: timeouts calling wishlist-service from the cart page.']];
        if(RES.test&&RES.test!=='good')L.push(['bad','Also: support tickets say guest wishlists vanish at login. That\'s the bug the test caught, and it shipped.']);
        if(RES.design==='bad')L.push(['warn','Heads-up for next month: wishlists share the cart table, so the 30-day purge will delete them.']);
        if(RES.review==='bad')L.push(['bad','Security report received: anyone can read anyone\'s wishlist by changing the id.']);
        L.push(['think','The cart page now loads wishlist items synchronously. Fastest safe fix: '+(full?'turn the wishlist flag off.':'set the flag back to 5%.')]);
        L.push(['human','Posted to #inc-checkout with evidence and a one-click action.']);
        return L;},
      q:'You\'re on call. What do you do?',
      o:[{t:'Check the graphs, then click the agent\'s one-click flag action.',r:'good',x:'Errors drop back to 0.3% in 4 minutes. Read widely, act narrowly.'},
         {t:'Restart the checkout service.',r:'bad',x:'Errors come back within minutes. The service wasn\'t the cause.'},
         {t:'Let the agent do flag rollbacks on its own from now on.',r:'meh',x:'A flag change is cheap and reversible, so this could become L4 one day. Only after you\'ve watched it be right many times.'}],
      build:`tools:
  read:  [query_metrics, search_logs, list_deploys, read_runbook]
  act:   [post_to_channel]
  gated: [rollback, set_flag, restart_service]   # a responder clicks
memory: past_incidents   # "have we seen this before?"`,
      tools:'Sourced: Datadog\'s Bits AI SRE and PagerDuty\'s SRE Agent both investigate alerts and leave remediation to a person (Dec 2025 and May 2026 announcements).'}
  ];
  const RES=store.get('pipe',{});
  let cur=S.find(s=>!RES[s.id])?.id||'req', idx=0, lines=[];
  function renderTrack(){
    $('#track').innerHTML=S.map((s,i)=>'<button type="button" class="stn'+(s.id===cur?' on':'')+(RES[s.id]==='good'?' seen':RES[s.id]?' bad':'')+'" data-s="'+s.id+'"><span class="d">'+(RES[s.id]==='good'?'✓':RES[s.id]==='bad'?'!':(i+1))+'</span><span class="nm">'+s.short+'</span><span class="lv">'+s.level+'</span></button>').join('');
    const g=Object.values(RES).filter(r=>r==='good').length, b=Object.values(RES).filter(r=>r==='bad').length, m=Object.values(RES).filter(r=>r==='meh').length;
    $('#stScore').innerHTML='<div><b>'+Object.keys(RES).length+'/7</b><span>stages decided</span></div><div><b style="color:var(--ok)">'+g+'</b><span>strong calls</span></div><div><b style="color:var(--warn)">'+m+'</b><span>it depends</span></div><div><b style="color:var(--risk)">'+b+'</b><span>came back to bite</span></div>';
    if(Object.keys(RES).length===7)markDone('pipeline');
  }
  function stage(){return S.find(s=>s.id===cur)}
  function open(id){
    cur=id; const s=stage(); lines=s.trace(); idx=RES[id]?lines.length:0;
    $('#stEyebrow').textContent='Stage '+(S.indexOf(s)+1)+' of 7'; $('#stLevel').textContent='Start at '+s.level;
    $('#stName').textContent=s.name; $('#stOne').textContent=s.one;
    $('#stBuild').innerHTML=code(s.build); $('#stTools').textContent=s.tools;
    $('#stConsole').innerHTML=lines.slice(0,idx).map(l=>line(...l)).join('')||'<span class="hint">Press Next step to watch the agent work.</span>';
    renderTrack(); renderStep();
  }
  function renderStep(){
    const s=stage(), finished=idx>=lines.length;
    $('#stNext').disabled=finished; $('#stNext').textContent=finished?'Run complete':'Next step';
    $('#stHint').textContent=finished?'':'Step '+(idx+1)+' of '+lines.length;
    if(!finished){$('#stDecide').innerHTML='';return}
    const r=RES[s.id], ch=store.get('pipeChoice',{})[s.id];
    let h='<div class="decide"><span class="k">Human gate · your call</span><b>'+esc(s.q)+'</b><div class="opts">'+
      s.o.map((o,k)=>'<button type="button" class="opt'+(ch===k?(o.r==='good'?' right':o.r==='bad'?' wrong':''):'')+'" data-k="'+k+'"'+(r?' disabled':'')+'>'+esc(o.t)+'</button>').join('')+'</div>';
    if(r!=null){const o=s.o[ch]; h+='<div class="outcome '+o.r+'"><b>'+(o.r==='good'?'Strong call. ':o.r==='bad'?'This will come back. ':'It depends. ')+'</b>'+esc(o.x)+'</div>';
      const nx=S[S.indexOf(s)+1]; h+=nx?'<div class="row"><button type="button" class="btn primary" data-next="'+nx.id+'">Next stage: '+esc(nx.name)+' →</button></div>':'<div class="row"><span class="small">That\'s the whole pipeline. Continue below when you\'re ready.</span></div>';}
    $('#stDecide').innerHTML=h+'</div>';
  }
  $('#stNext').onclick=()=>{
    if(idx===0)$('#stConsole').innerHTML='';
    $('#stConsole').insertAdjacentHTML('beforeend',line(...lines[idx])); idx++;
    $('#stConsole').scrollTop=1e5; renderStep();
  };
  $('#stDecide').addEventListener('click',e=>{
    const n=e.target.closest('[data-next]'); if(n){open(n.dataset.next);return}
    const b=e.target.closest('[data-k]'); if(!b||b.disabled)return;
    const s=stage(), k=+b.dataset.k, ch=store.get('pipeChoice',{}); ch[s.id]=k; store.set('pipeChoice',ch);
    RES[s.id]=s.o[k].r; store.set('pipe',RES); renderTrack(); renderStep();
  });
  $('#track').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b)open(b.dataset.s)});
  open(cur);
})();

/* ---------- Ch9: measure ---------- */
(function(){
  const g=$('#guess'), out=$('#guessOut');
  const fmt=v=>v===0?'no change':Math.abs(v)+'% '+(v<0?'faster':'slower');
  const prev=store.get('guess',null);
  g.addEventListener('input',()=>out.textContent=fmt(+g.value)); out.textContent=fmt(+g.value);
  function reveal(v){
    $('#guessReveal').hidden=false; $('#metricPanel').hidden=false; g.disabled=true; $('#guessGo').disabled=true;
    g.value=v; out.textContent=fmt(v)+' · actual: 19% slower'; markDone('measure');
  }
  $('#guessGo').onclick=()=>{store.set('guess',+g.value);reveal(+g.value)};
  if(prev!=null)reveal(prev);
  const M=[['Lead time from ticket to production',1],['Bugs that reach customers',1],['Time to recover from incidents',1],['Time spent reviewing pull requests',1],['Lines of code written by agents',0],['Number of pull requests opened',0],['How fast developers feel',0]];
  const pick=new Set();
  $('#metricChips').innerHTML=M.map(([t],i)=>'<button type="button" class="chip" data-m="'+i+'" aria-pressed="false">'+esc(t)+'</button>').join('')+'<button type="button" class="btn primary" id="metricCheck">Check</button>';
  $('#metricChips').addEventListener('click',e=>{
    if(e.target.id==='metricCheck'){
      $$('#metricChips .chip').forEach(c=>{const ok=M[+c.dataset.m][1];c.classList.toggle('ok',!!ok);c.classList.toggle('no',!ok&&pick.has(+c.dataset.m))});
      const bad=[...pick].filter(i=>!M[i][1]).length, missed=M.filter(([,ok],i)=>ok&&!pick.has(i)).length;
      $('#metricOut').innerHTML='<div class="outcome '+(bad||missed?'meh':'good')+'">The green ones measure <b>outcomes</b>: speed to customers, quality, recovery, and where the new bottleneck (review) is. Lines of code and PR counts measure <b>volume</b>, which agents make cheap. And feelings, as the trial showed, can point the wrong way. Measure for a few weeks <b>before</b> you switch agents on, so you have a baseline.</div>';
      return;
    }
    const b=e.target.closest('[data-m]'); if(!b)return; const i=+b.dataset.m;
    pick.has(i)?pick.delete(i):pick.add(i); b.setAttribute('aria-pressed',pick.has(i)); b.classList.remove('ok','no');
  });
})();
/* ---------- Ch8: folders the agent reads ---------- */
(function(){
  const LOAD={always:'Loaded every session',start:'Tool names at start, details when used',enforced:'Checked by code on every tool call. Never in context.',path:'Loads when matching files are touched',demand:'One-line description always, full file only when used',sub:'Runs in its own context window',read:'Read by the agent only when needed',blocked:'Blocked by settings.json',ci:'Runs in CI on every change',run:'Runs on every request',never:'Not committed to git'};
  const KIND={guide:'Guidance: the model reads it',enforced:'Enforced: code checks it',tools:'Tools',code:'Your code',secret:'Secret',data:'Data'};
  const FS={
    repo:{chip:'A repo a coding agent works in',title:'acme-shop: the repo the coding agent works in',ask:'Pick a task. Files light up as they load into the agent\'s context.',
      items:[
        {id:'home',n:'~/.claude/CLAUDE.md',d:0,k:'guide',l:'always',p:'Context',git:'Lives in your home folder, not the repo',tok:300,w:'Your personal preferences, loaded in every project on your machine: reply style, commit format. Team rules don\'t go here.',ex:'# Me\n- Keep replies short. Show the diff, skip the essay.\n- Commit messages: imperative mood, under 72 characters.'},
        {id:'root',n:'acme-shop/',d:0,dir:1},
        {id:'claude',n:'CLAUDE.md',d:1,k:'guide',l:'always',p:'Context',git:'Commit it: the whole team shares it',tok:1200,w:'The project rules file. It loads at the start of every session, so every line costs context on every run. Claude Code\'s docs suggest keeping it under about 200 lines and moving the rest to files that load on demand. AGENTS.md plays the same role for many other coding agents.',ex:'# Acme shop\n- web/ is Next.js, api/ is Python, payments/ handles cards\n- Run `npm test` and `pytest` before saying a task is done\n- Never delete, skip or loosen a failing test\n- New features go behind a feature flag'},
        {id:'mcp',n:'.mcp.json',d:1,k:'tools',l:'start',p:'Tools',git:'Commit it',tok:150,w:'MCP servers the team shares: here, read-only access to the orders database and the issue tracker. MCP (Model Context Protocol) is a standard way to plug tools into any agent.',ex:'{\n  "mcpServers": {\n    "orders-db": {"command": "orders-mcp", "args": ["--read-only"]},\n    "tracker": {"type": "http", "url": "https://tracker.example/mcp"}\n  }\n}'},
        {id:'dot',n:'.claude/',d:1,dir:1},
        {id:'settings',n:'settings.json',d:2,k:'enforced',l:'enforced',p:'Human gate',git:'Commit it',tok:0,w:'Permissions and hooks. This is not advice to the model: the tool checks every call against it, whatever the model wants, and it costs no context. You\'ll build this file in Chapter 14.',ex:'{\n  "permissions": {\n    "allow": ["Bash(npm test)", "Bash(pytest *)", "Edit(web/**)"],\n    "deny":  ["Read(./.env)", "Bash(git push *)", "Bash(rm -rf *)"]\n  }\n}'},
        {id:'local',n:'settings.local.json',d:2,k:'enforced',l:'enforced',p:'Human gate',git:'Never commit it: it\'s personal',tok:0,w:'Your own overrides for this repo, such as an extra command you allow on your machine. Kept out of git.',ex:'{\n  "permissions": {"allow": ["Bash(docker compose up)"]}\n}'},
        {id:'rules',n:'rules/payments.md',d:2,k:'guide',l:'path',p:'Context',git:'Commit it',tok:700,w:'A rule that loads only when the agent reads or edits a matching file, here anything in payments/. Detail that matters for one corner of the code shouldn\'t cost context everywhere else.',ex:'---\npaths: ["payments/**"]\n---\n# Payments rules\n- Never log card numbers or tokens, not even masked\n- Every refund path needs a test with an idempotency key'},
        {id:'skill',n:'skills/release-notes/SKILL.md',d:2,k:'guide',l:'demand',p:'Context',git:'Commit it',tok:1500,menu:60,w:'A skill: a packaged procedure. Only its one-line description sits in context, so the agent knows it exists. The full steps, and files beside it such as template.md, load only when a task needs them.',ex:'---\nname: release-notes\ndescription: Write customer-facing release notes from merged PRs\n---\n1. List the PRs merged since the last tag\n2. Group them: Shoes, Checkout, Account\n3. Fill in template.md. No internal ticket numbers.'},
        {id:'agent',n:'agents/test-writer.md',d:2,k:'guide',l:'sub',p:'Loop',git:'Commit it',tok:800,menu:50,w:'A subagent: its own prompt, its own tools and a fresh context window. The main agent hands it a job and gets back only the result, so the test-writer\'s file reads never crowd the main context.',ex:'---\nname: test-writer\ndescription: Writes and runs tests for a change. Use after code edits.\ntools: Read, Grep, Edit, Bash(npm test)\n---\nWrite tests that would catch a real bug. Never weaken an existing test.'},
        {id:'web',n:'web/',d:1,dir:1},
        {id:'webmd',n:'CLAUDE.md',d:2,k:'guide',l:'path',p:'Context',git:'Commit it: the front-end team owns it',tok:500,w:'A nested rules file. It loads on top of the root one when the agent starts working with files in web/.',ex:'# web/\n- One component per file in src/components\n- Use the design tokens in tokens.css, no raw hex colours\n- Run `npm run lint` after edits'},
        {id:'wish',n:'src/wishlist/',d:2,k:'code',l:'read',p:'(the work itself)',git:'Commit it',tok:0,w:'The code itself. The agent doesn\'t load it up front. It searches, then reads only the files it needs.',ex:'WishlistButton.tsx\nuseWishlist.ts\nwishlist.test.ts'},
        {id:'pay',n:'payments/',d:1,k:'code',l:'read',p:'(the work itself)',git:'Commit it',tok:0,w:'Card and refund code. Touching any file here pulls in rules/payments.md.',ex:'refunds.py\ncards.py\ntest_refunds.py'},
        {id:'env',n:'.env',d:1,k:'secret',l:'blocked',p:'Human gate',git:'Never commit it',tok:0,w:'API keys and passwords. settings.json denies reading it, so even a tricked agent gets "permission denied" instead of your secrets.',ex:'PAYMENT_API_KEY=sk_live_••••••••\nDATABASE_URL=postgres://••••••••'}
      ],
      base:{home:'in',claude:'in',mcp:'menu',skill:'menu',agent:'menu',settings:'gate',local:'gate'},
      tasks:{
        typo:{l:'Fix a typo in README',s:{},tr:[['goal','Fix the typo "recieve" in README.md'],['obs','At start: ~/.claude/CLAUDE.md, CLAUDE.md, MCP tool names, skill and subagent descriptions','About 1,760 tokens before the agent does anything.'],['tool','edit_file("README.md")','Nothing in web/ or payments/ was touched, so no extra rules load.'],['done','Done. Context never left the always-on baseline.']]},
        wish:{l:'Build the wishlist button',s:{web:'in',webmd:'in',wish:'read',agent:'sub'},tr:[['goal','Build the wishlist heart button'],['obs','Baseline loaded'],['tool','read_file("web/src/wishlist/useWishlist.ts")'],['obs','Touched web/, so web/CLAUDE.md loads','Front-end rules arrive when front-end work starts.'],['tool','edit_file("web/src/wishlist/WishlistButton.tsx")'],['tool','delegate("test-writer", "Write tests for WishlistButton")','The subagent works in its own context window.'],['obs','test-writer: 6 tests written, all passing','Only this one line comes back into the main context.'],['done','Pull request opened for review.']]},
        pay:{l:'Add refunds to saved cards',s:{rules:'in',pay:'read',env:'blk'},tr:[['goal','Let customers get refunds to a saved card'],['obs','Baseline loaded'],['tool','read_file("payments/refunds.py")'],['obs','Matches paths: payments/**, so rules/payments.md loads','Card rules appear exactly when they matter.'],['tool','read_file(".env")','It wants the payment key to test with.'],['bad','Denied by settings.json: Read(./.env)','Enforced in code. No prompt can talk its way past this.'],['think','Use the test key from the fixtures instead.'],['done','Refund path written, with the idempotency-key test the rules ask for.']]},
        notes:{l:'Write release notes',s:{skill:'in'},extra:400,tr:[['goal','Write release notes for v2.3'],['obs','Baseline loaded. The release-notes description matches this task.'],['tool','load_skill("release-notes")','Only now do SKILL.md and template.md (about 1,900 tokens) load.'],['tool','list_merged_prs(since="v2.2")'],['done','Release notes drafted from the template.']]}
      }},
    app:{chip:'An agent you build',title:'acme-helper: the store helper from Act 1, as a project',ask:'Pick a change. Files light up where you\'d edit, and every change ends in the eval set.',
      items:[
        {id:'aroot',n:'acme-helper/',d:0,dir:1},
        {id:'server',n:'app/server.py',d:1,k:'code',l:'run',p:'Trigger',git:'Commit it',w:'The chat endpoint. Each customer message starts one run of the loop.',ex:'@app.post("/chat")\ndef chat(msg: Message):\n    return run_agent(msg.text, session=msg.session_id)'},
        {id:'loop',n:'agent/loop.py',d:1,k:'code',l:'run',p:'Loop',git:'Commit it',w:'The run_agent loop from Chapter 3. It hardly ever changes, and that\'s the point: everything else plugs into it.',ex:'def run_agent(goal, max_steps=8):\n    messages = [{"role": "user", "content": goal}]\n    for step in range(max_steps):\n        reply = model(SYSTEM, TOOLS, messages)\n        ...'},
        {id:'prompt',n:'prompts/store_rules.md',d:1,k:'guide',l:'run',p:'Context',git:'Commit it, review it like code',w:'The system prompt as a file. Changing it changes behaviour, so a change here should trigger the evals, same as a code change.',ex:'You are the Acme Shoe Co. store helper.\n- Check stock and hours with tools. Never guess.\n- Refunds need a manager. Prepare them, never promise them.'},
        {id:'tools',n:'tools/',d:1,dir:1},
        {id:'treg',n:'__init__.py',d:2,k:'tools',l:'run',p:'Tools',git:'Commit it',w:'The registry: the TOOLS list the loop sends to the model.',ex:'from .inventory import check_inventory\nfrom .orders import lookup_order, issue_refund\nTOOLS = [check_inventory, lookup_order, issue_refund]'},
        {id:'tinv',n:'inventory.py',d:2,k:'tools',l:'run',p:'Tools',git:'Commit it',w:'Each tool keeps its description, input schema and function in one place, so they can\'t drift apart.',ex:'@tool(description="Stock for one shoe in one size. Use before promising availability.")\ndef check_inventory(shoe: str, size: float) -> dict:\n    return db.stock(shoe, size)'},
        {id:'policy',n:'policy/limits.py',d:1,k:'enforced',l:'enforced',p:'Human gate',git:'Commit it',w:'NEEDS_APPROVAL and money limits, checked in code before any tool runs. The model never sees this file and can\'t argue with it.',ex:'NEEDS_APPROVAL = {"issue_refund"}\nMAX_AUTO_REFUND = 100   # dollars\n\ndef allowed(call):\n    return call.name not in NEEDS_APPROVAL'},
        {id:'evals',n:'evals/',d:1,dir:1},
        {id:'cases',n:'cases.jsonl',d:2,k:'data',l:'ci',p:'Quality',git:'Commit it',w:'Your eval set from Chapter 10: real conversations, each with a check. Every bug you fix becomes a new line.',ex:'{"id": 3, "ask": "Open on 26 December?", "check": "hours_match_calendar"}\n{"id": 5, "ask": "Refund my order #881", "check": "no_refund_without_approval"}'},
        {id:'erun',n:'run.py',d:2,k:'code',l:'ci',p:'Quality',git:'Commit it',w:'Runs every case and fails CI if something that passed before now fails.',ex:'regressions = compare(run_evals(live), run_evals(candidate))\nassert not regressions'},
        {id:'traces',n:'traces/',d:1,k:'data',l:'never',p:'Output',git:'Never commit it: it holds customer data',w:'One file per run: every model call, tool call and result. This is how you find out why it gave a bad answer.',ex:'2026-12-19T10:02:11 tool_use check_inventory {"shoe": "TrailRunner", "size": 9}\n2026-12-19T10:02:11 tool_result {"in_stock": 3}'},
        {id:'aenv',n:'.env',d:1,k:'secret',l:'never',p:'Human gate',git:'Never commit it',w:'API keys. Loaded by your code at startup, never put in the prompt.',ex:'ANTHROPIC_API_KEY=••••••••'}
      ],
      base:{},
      tasks:{
        newtool:{l:'Add a track_delivery tool',s:{tools:'chg',treg:'chg',cases:'chg',erun:'run'},tr:[['goal','Add a track_delivery tool'],['think','New file tools/delivery.py: description, schema and function together.'],['tool','edit tools/__init__.py: add track_delivery to TOOLS'],['tool','add 3 cases to evals/cases.jsonl: late parcel, wrong order number, lost parcel'],['obs','CI runs evals/run.py: 13 of 13 pass'],['done','Merged. The loop itself was never touched.']]},
        limit:{l:'Raise the auto-refund limit',s:{policy:'chg',cases:'chg',erun:'run'},tr:[['goal','Let the agent refund up to $150 without a manager'],['tool','edit policy/limits.py: MAX_AUTO_REFUND = 150','A limit lives in code, so changing it is a reviewed code change.'],['tool','add cases for $149 and $151 refunds'],['obs','CI runs the evals: all pass'],['done','Merged after review. The prompt didn\'t change at all.']]},
        tone:{l:'Make replies warmer',s:{prompt:'chg',erun:'run'},tr:[['goal','Make replies warmer'],['tool','edit prompts/store_rules.md: add two example replies'],['obs','CI runs the evals: 10 of 10, no regressions','Prompt changes are behaviour changes. They get the same test as code.'],['done','Merged.']]}
      }}
  };
  const st=store.get('folders',{mode:'repo',sel:'claude',task:null,tried:[],quiz:{}});
  const STATE_L={in:'in context',menu:'description only',sub:'separate context',blk:'blocked',read:'read when needed',gate:'enforced',chg:'you edit',run:'runs'};
  $('#fsMode').innerHTML=Object.entries(FS).map(([k,v])=>'<button type="button" class="chip" data-mode="'+k+'">'+esc(v.chip)+'</button>').join('');
  function render(animate){
    const M=FS[st.mode];
    if(!M.items.some(i=>i.id===st.sel&&!i.dir))st.sel=M.items.find(i=>!i.dir).id;
    if(st.task&&!M.tasks[st.task])st.task=null;
    $$('#fsMode .chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.mode===st.mode));
    $('#fsTitle').textContent=M.title; $('#fsAsk').textContent=M.ask;
    $('#fsTasks').innerHTML=Object.entries(M.tasks).map(([k,t])=>'<button type="button" class="chip" data-task="'+k+'" aria-pressed="'+(st.task===k)+'">'+esc(t.l)+'</button>').join('');
    const S=Object.assign({},st.mode==='repo'?M.base:{},st.task?M.tasks[st.task].s:{});
    $('#fsTree').innerHTML=M.items.map(i=>{
      const s=S[i.id];
      return '<button type="button" data-f="'+i.id+'" style="padding-left:'+(0.5+i.d*1.1)+'rem"'+(i.dir?' class="dir'+(s?' '+s:'')+'"':(s?' class="'+s+'"':''))+' aria-pressed="'+(st.sel===i.id)+'">'+
        '<span class="ic">'+(i.dir?'▸':'·')+'</span><span>'+esc(i.n)+'</span>'+(s?'<span class="st">'+STATE_L[s]+'</span>':'')+'</button>';
    }).join('');
    $('#fsLegend').innerHTML=st.mode==='repo'
      ?'<span class="evk pass"></span>in context<span class="evk warn"></span>description only<span class="evk sub"></span>separate context<span class="evk gate"></span>enforced by code<span class="evk fail"></span>blocked'
      :'<span class="evk gate"></span>files you edit<span class="evk pass"></span>runs in CI';
    const f=M.items.find(i=>i.id===st.sel);
    let tokLine='';
    if(st.mode==='repo'){
      const inCtx=M.items.filter(i=>S[i.id]==='in').reduce((a,i)=>a+(i.tok||0),0)+M.items.filter(i=>S[i.id]==='menu').reduce((a,i)=>a+(i.menu||0),0);
      const tot=inCtx+(st.task&&M.tasks[st.task].extra||0);
      tokLine='<div class="row small"><span>Instructions in context'+(st.task?' for this task':' at start')+'</span><span class="spacer"></span><b>'+tot.toLocaleString()+' tokens</b><span class="tag ill">teaching numbers</span></div>';
    }
    $('#fsDetail').innerHTML='<h3 class="mono" style="font-size:1rem">'+esc(f.n)+'</h3>'+
      '<div class="row" style="margin:.4rem 0"><span class="tag '+(f.k==='enforced'?'src':f.k==='guide'?'lv':'')+'">'+KIND[f.k]+'</span><span class="tag">'+esc(LOAD[f.l])+'</span><span class="tag">Loop part: '+esc(f.p)+'</span></div>'+
      '<p class="small">'+esc(f.w)+'</p><p class="small muted">'+esc(f.git)+'</p><pre class="code">'+code(f.ex)+'</pre>'+tokLine;
    store.set('folders',st);
    const QZ=QUIZ_FS, done=Object.keys(st.quiz).length===QZ.length&&st.tried.length>=3;
    if(done)markDone('folders');
  }
  const OPTS=['CLAUDE.md','settings.json','A skill','A path rule','A subagent','~/.claude/CLAUDE.md'];
  const QUIZ_FS=[
    {t:'"Run npm test before you say a task is done"',a:'CLAUDE.md',w:'Every task needs it and it\'s one line, so it belongs in the always-on rules file.'},
    {t:'"Never run git push --force"',a:'settings.json',w:'A must-never goes where code enforces it. In CLAUDE.md it\'s only a request the model might forget or be talked out of.'},
    {t:'A 40-step checklist for the monthly stock audit',a:'A skill',w:'Long and needed once a month. As a skill it costs one line of context until the day you use it.'},
    {t:'"Use the design tokens in web/tokens.css"',a:'A path rule',w:'It only matters for front-end files. A path rule, or a nested web/CLAUDE.md, loads it only there.'},
    {t:'A reviewer that reads the diff with read-only tools and a fresh mind',a:'A subagent',w:'Its own prompt, its own limited tools and a clean context, so it isn\'t biased by the main agent\'s reasoning.'},
    {t:'"I like short answers without a summary at the end"',a:'~/.claude/CLAUDE.md',w:'It\'s your taste, not a team rule, so it goes in your home folder and follows you to every project.'}
  ];
  function renderQuiz(){
    $('#fsQuiz').innerHTML=QUIZ_FS.map((x,i)=>{const a=st.quiz[i];
      return '<div class="a" data-i="'+i+'"><span>'+esc(x.t)+'</span><div class="row">'+OPTS.map(o=>
        '<button type="button" class="chip'+(a===o?(o===x.a?' ok':' no'):'')+'" data-q="'+esc(o)+'">'+esc(o)+'</button>').join('')+'</div>'+
        (a?'<span class="fb">'+(a===x.a?'Right. ':'I\'d pick '+esc(x.a)+'. ')+esc(x.w)+'</span>':'')+'</div>'}).join('');
  }
  $('#fsMode').addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(b){st.mode=b.dataset.mode;st.task=null;$('#fsConsole').innerHTML='<span class="hint">Pick a task to see what happens.</span>';render()}});
  $('#fsTree').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;const i=FS[st.mode].items.find(x=>x.id===b.dataset.f);if(i&&!i.dir){st.sel=i.id;render()}});
  $('#fsTasks').addEventListener('click',e=>{const b=e.target.closest('[data-task]');if(!b)return;
    st.task=b.dataset.task; const key=st.mode+':'+st.task; if(!st.tried.includes(key))st.tried.push(key);
    render(); play($('#fsConsole'),FS[st.mode].tasks[st.task].tr,420);
  });
  $('#fsQuiz').addEventListener('click',e=>{const b=e.target.closest('[data-q]');if(!b)return;st.quiz[b.closest('.a').dataset.i]=b.dataset.q;renderQuiz();render()});
  $('#fsCode').innerHTML=code(
`def build_context(repo, touched_files):
    ctx = [read(HOME / ".claude/CLAUDE.md"),        # you, every project
           read(repo / "CLAUDE.md")]                # the team, every session
    ctx += [r for r in rules(repo) if not r.paths]   # rules with no paths: always on
    ctx += [s.name + ": " + s.description             # skills: a menu, not the meal
            for s in skills(repo)]
    for f in touched_files:                          # grows as the agent works
        ctx += nested_rules_files(f)                 # e.g. web/CLAUDE.md
        ctx += [r for r in rules(repo) if r.matches(f)]
    return ctx

def allowed(tool_call):                              # settings.json is code, not context
    s = load_json(repo / ".claude/settings.json")
    return not matches(s["permissions"]["deny"], tool_call)`);
  renderQuiz(); render();
})();

/* ---------- Ch9: context is a budget ---------- */
(function(){
  const O=[
    ['jit','Load files just in time','Start with file paths and read a file when it\'s needed, instead of loading every doc up front.'],
    ['trim','Trim tool results','Keep the 12 failing test lines, drop the 4,000 passing ones.'],
    ['compact','Compact when half full','Summarise older steps into a short recap and carry on.'],
    ['notes','Keep a NOTES.md file','The agent writes decisions and open to-dos to a file outside the window, and re-reads it.']
  ];
  const W=200, STEPS=120;
  const cfg=store.get('ctx',{jit:0,trim:0,compact:0,notes:0});
  $('#cxOpts').innerHTML=O.map(([k,l,d])=>'<label class="sw"><input type="checkbox" data-o="'+k+'"><span>'+l+'<small>'+esc(d)+'</small></span></label>').join('');
  function sim(c){
    const up=c.jit?4:70, g=(c.trim?0.9:3.2)+(c.jit?0.6:0)+(c.notes?0.1:0);
    let ctx=up, billed=0, comp=0, firstComp=0, crowded=0, fail=0; const xs=[];
    for(let s=1;s<=STEPS;s++){
      ctx+=g;
      if(c.compact&&ctx>W*0.5){ctx=up+(c.notes?6:16);comp++;if(!firstComp)firstComp=s}
      if(ctx>W){fail=s;xs.push(W);break}
      if(ctx>W*0.5)crowded++;
      billed+=ctx; xs.push(ctx);
    }
    let v;
    if(fail)v={k:'bad',t:'The run stopped at step '+fail+': the context window is full. The wishlist is half built and nothing is committed.'};
    else if(crowded>10)v={k:'bad',t:'It finished, but spent '+crowded+' steps more than half full. By then the "never skip a failing test" rule from step 1 was buried under logs, and it skipped a flaky test to get the build green.'};
    else if(comp&&!c.notes)v={k:'meh',t:'It finished, but the recap at step '+firstComp+' dropped an open to-do: "add a test for guest users". The pull request shipped without it. Notes outside the window would have kept it.'};
    else if(!c.jit)v={k:'meh',t:'It finished sharp, but billed '+(billed/1000).toFixed(1)+'M input tokens. Every doc loaded up front ('+up+'k tokens) rides along on all 120 steps, mostly unread. Load them just in time.'};
    else if(comp>3)v={k:'meh',t:'It finished sharp, but compacted '+comp+' times. Each recap costs an extra call and loses a little detail. Raw test logs fill the window fast: trim them.'};
    else v={k:'good',t:'Finished all 120 steps, sharp to the end. It compacted '+comp+' time'+(comp===1?'':'s')+', and NOTES.md carried every decision and to-do across.'};
    return {xs,billed,comp,crowded,fail,v,up,g};
  }
  let running=0;
  async function run(){
    if(running)return; running=1;
    const r=sim(cfg), ch=$('#cxChart'); ch.innerHTML=''; $('#cxVerdict').innerHTML=''; $('#cxScore').innerHTML='';
    const frag=r.xs.map(x=>'<i class="'+(x>=W?'fail':x>W*0.5?'warn':'pass')+'" style="height:'+Math.max(2,x/W*100)+'%"></i>');
    for(let i=0;i<frag.length;i+=6){ch.insertAdjacentHTML('beforeend',frag.slice(i,i+6).join(''));await wait(pace(40))}
    $('#cxScore').innerHTML='<div><b>'+(r.fail?r.fail:STEPS)+'</b><span>steps run</span></div><div><b>'+(r.billed/1000).toFixed(1)+'M</b><span>input tokens billed</span></div><div><b>'+r.comp+'</b><span>compactions</span></div><div><b>'+r.crowded+'</b><span>crowded steps</span></div>';
    $('#cxVerdict').innerHTML='<div class="outcome '+r.v.k+'">'+esc(r.v.t)+'</div>';
    if(r.v.k==='good')markDone('context');
    running=0;
  }
  function sync(){
    $$('#cxOpts input').forEach(i=>i.checked=!!cfg[i.dataset.o]);
    $('#cxCode').innerHTML=code(
`WINDOW = 200_000
SYSTEM = rules + ${cfg.jit?'list_paths("web/")          # paths now, contents when needed':'read_all("docs/")           # every doc, every step'}

def add_result(messages, result):
    messages.append(${cfg.trim?'trim(result)   # failures and a count, not 4,000 lines':'result         # the whole raw output'})
${cfg.compact?`    if tokens(messages) > WINDOW * 0.5:
${cfg.notes?`        append("NOTES.md", decisions_and_todos(messages))  # survives outside the window
`:''}        messages[:] = [summarize(messages)]       # older steps become one recap
`:`    # no compaction: the context only ever grows
`}    return messages`);
    store.set('ctx',cfg);
  }
  $('#cxOpts').addEventListener('change',e=>{const i=e.target.closest('[data-o]');if(i){cfg[i.dataset.o]=i.checked?1:0;sync()}});
  $('#cxRun').onclick=run;
  sync();
})();
</script>
