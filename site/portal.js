(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  let discordReturn;
  if ($('.account') && location.hash.startsWith('#discord-roles?')) {
    discordReturn = new URLSearchParams(location.hash.slice('#discord-roles?'.length));
    history.replaceState(null, '', '/account/#discord-roles');
  }
  const preview = location.origin === 'http://127.0.0.1:8051';
  const api = {
    'https://wizardshowdown.com': 'https://ws.wizardshowdown.com',
    'http://127.0.0.1:8050': 'http://127.0.0.1:8787',
    'http://localhost:8050': 'http://localhost:8787',
    'http://127.0.0.1:8051': 'http://127.0.0.1:8788'
  }[location.origin];
  const local = api?.startsWith('http:');
  const number = value => value.toLocaleString('en-US');
  const money = cents => '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
  const date = time => new Date(time * 1000).toLocaleDateString(undefined, {dateStyle:'medium'});
  const node = (tag, text = '', style = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = style;
    return el;
  };
  const icon = name => Object.assign(node('img'), {src:'/site/' + name, alt:'', draggable:false});
  const link = (text, href, style = 'primary') => Object.assign(node('a', text, style), {href, draggable:false});
  const button = (text, action, style = 'primary') => {
    const el = node('button', text, style);
    el.onclick = action;
    return el;
  };
  function message(el, text, ...other) {
    el.hidden = !text;
    el.replaceChildren(text, ...other);
  }
  function select(key, value) {
    document.querySelectorAll('[data-' + key + ']').forEach(el =>
      el.setAttribute('aria-pressed', String(el.dataset[key] === value)));
  }

  // The profile service owns the session. Never read or persist the cookie in script.
  async function request(route, body = {}) {
    if (!api) throw Error('Open Wizard Showdown on its official site or local preview to sign in.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let response, data;
    try {
      response = await fetch(api + '/v1/' + route, {
        method:'POST', credentials:'include', cache:'no-store', redirect:'error',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:controller.signal
      });
      data = await response.json();
    } catch {
      throw Error('Couldn’t reach the profile service. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw Object.assign(Error(data.error || 'Please try again.'), {status:response.status, data});
    return data;
  }
  const identity = account => ({expected_player:account.player, expected_session:account.generation});
  let user = null, catalog, offline = '';
  function signed(route, body = {}) {
    return request(route, {...body, ...identity(user)});
  }
  function showName() {
    if (!user) return;
    $('.sign span').textContent = 'My profile';
    $('.sign').href = '/account/';
    const profile = $('footer a[href="/sign-in/"]');
    profile.textContent = 'My profile';
    profile.href = '/account/';
    $('footer a[href="/sign-up/"]').hidden = true;
  }
  async function current() {
    try {
      return await request('me', $('.shop') ? {shop:true} : {});
    } catch (error) {
      if (error.status !== 401) throw error;
      return null;
    }
  }
  const badge = rank => icon('badge_' + rank.name.toLowerCase() + '.webp');
  function planSelection() {
    const query = new URLSearchParams(location.search);
    const rank = catalog.ranks.findIndex(tier => tier.name === query.get('rank'));
    const kind = query.get('plan');
    return {index:Math.max(rank, 0), kind:['annual','monthly'].includes(kind) ? kind : 'permanent'};
  }
  function wallet() {
    const box = $('.wallet');
    box.hidden = !user;
    if (user) {
      box.replaceChildren(icon('aether_400.webp'), node('span', (user.unlimited_aether ? '∞' : number(user.aether)) + ' Aether'),
        icon('renown.png'), node('span', number(user.renown) + ' Renown'));
    }
  }
  let resendTimer, preferenceVersion = 0, savingPreference = false;
  function emailPreferences() {
    const toggle = $('#release-toggle'), resend = $('#release-resend');
    if (!toggle) return;
    clearTimeout(resendTimer);
    const {state, retry_seconds:wait} = user.release_emails || {};
    const pending = state === 'pending' || state === 'failed';
    const enabled = state === 'on';
    const status = $('#release-status');
    toggle.hidden = !state;
    resend.hidden = !pending;
    if (!state) {
      status.textContent = 'Release email preferences are temporarily unavailable.';
      return;
    }
    const label = enabled ? 'Release emails are on.' : 'Release emails are off.';
    const note = state === 'pending' ? 'Check your inbox to confirm within 24 hours.' :
      state === 'failed' ? 'We couldn’t send your confirmation. Please try again.' :
      enabled ? 'We’ll email you about major updates and new features.' :
      'Get occasional news about major updates and new features.';
    status.replaceChildren(node('strong', label), ' ' + note);
    toggle.textContent = enabled ? 'Unsubscribe' : pending ? 'Cancel request' : 'Get release emails';
    toggle.disabled = false;
    resend.disabled = wait > 0;
    resend.textContent = wait > 0 ? 'Resend available in a minute' : 'Resend confirmation';
    if (pending && wait > 0) resendTimer = setTimeout(() => {
      resend.disabled = false;
      resend.textContent = 'Resend confirmation';
    }, wait * 1000);

    async function update(subscribe) {
      if (savingPreference) return;
      clearTimeout(resendTimer);
      savingPreference = toggle.disabled = resend.disabled = true;
      preferenceVersion++;
      message($('#release-error'), '');
      status.textContent = subscribe ? 'Requesting a confirmation email…' : 'Saving your preference…';
      try {
        const result = await signed('email_preferences', {release_emails:subscribe});
        user.release_emails = result.release_emails;
      } catch (error) {
        if (error.status === 401) return location.reload();
        message($('#release-error'), error.message);
      } finally {
        savingPreference = false;
        emailPreferences();
      }
    }
    toggle.onclick = () => update(!enabled && !pending);
    resend.onclick = () => update(true);
  }
  let linking = false;
  function discordPanel() {
    const panel = $('#discord-roles');
    if (!panel) return;
    panel.hidden = !user.discord;
    if (panel.hidden) return;
    const {state, suffix} = user.discord;
    const linked = state === 'linked', removing = state === 'removing';
    const toggle = $('#discord-toggle');
    $('#discord-status').textContent = removing ? 'Removing roles… Check back in a moment.' :
      linked ? 'Linked to Discord ID ending in ' + suffix + '. Role changes may take a few minutes.' :
      'Optional · Join the server and link your account to display your roles.';
    toggle.textContent = linked ? 'Disconnect Discord' : removing ? 'Check status' : 'Link Discord';
    toggle.disabled = false;
    toggle.onclick = async () => {
      if (linking) return;
      if (linked && !confirm('Remove your synced Wizard Showdown roles from Discord? Your subscription and in-game rewards won’t change.')) return;
      toggle.disabled = linking = true;
      preferenceVersion++;
      message($('#discord-error'), '');
      try {
        if (removing) user.discord = (await signed('me')).discord;
        else if (linked) user.discord = await signed('discord_link', {action:'unlink'});
        else {
          const {url} = await signed('discord_link', {action:'start', consent:true});
          const target = new URL(url);
          if (target.origin !== 'https://discord.com' || target.pathname !== '/oauth2/authorize') {
            throw Error('Couldn’t open Discord. Try again.');
          }
          location.assign(target.href);
        }
      } catch (error) {
        if (error.status === 401) return location.reload();
        message($('#discord-error'), error.message);
      } finally {
        linking = false;
        discordPanel();
      }
    };
  }
  function showProfile() {
    $('.loading').hidden = true;
    $('#profile').hidden = false;
    const staff = $('#staff-link');
    if (staff) {
      staff.hidden = !user.staff_role;
      staff.textContent = user.staff_role === 'moderator' ? 'Moderation' : 'Dashboard';
    }
    const {profile, stats, supporter} = user;
    $('#wizard').textContent = profile.username;
    $('#account-level').textContent = user.xp ? ' · Level ' + user.xp.level : '';
    emailPreferences();
    discordPanel();
    wallet();
    const school = profile.spellbook, book = catalog.books[school];
    $('#school-icon').src = '/site/' + school + '.png';
    $('#school').textContent = book.name + ' spellbook';
    const saved = profile.loadouts[school];
    const equipped = saved?.length === 4 && saved.every(id => Object.hasOwn(book.spells, id)) ? saved : book.defaults;
    $('#spells').replaceChildren(...equipped.map(id => {
      const spell = node('div');
      spell.append(icon('spell-' + school + '-' + id + '.webp'), book.spells[id]);
      return spell;
    }));
    const outfits = user.owned.filter(id => catalog.items[id]);
    const worn = Object.values(profile.equipped || {});
    $('.collection').hidden = !outfits.length;
    $('#collection').textContent = outfits.length + (outfits.length === 1 ? ' cosmetic unlocked' : ' cosmetics unlocked');
    $('#unlocks').replaceChildren(...outfits.map(id =>
      node('li', catalog.items[id] + (worn.includes(id) ? ' · Equipped' : ''), worn.includes(id) ? 'gift' : '')));
    const details = $('#member-details');
    details.replaceChildren();
    if (user.payments?.membership) {
      details.append(node('h2', '✦ Supporter', 'gift'), node('p', 'Active through ' + date(user.payments.through)));
    } else if (preview && supporter?.rank >= 0) {
      const rank = supporter.ranks[supporter.rank];
      details.append(badge(rank), node('h2', rank.name + (supporter.rank ? ' Supporter' : '')));
      if (supporter.permanent_rank >= 0) {
        details.append(node('p', 'Lifetime badge · ' + supporter.ranks[supporter.permanent_rank].name));
      }
      if (supporter.membership) {
        details.append(node('p', supporter.ranks[supporter.membership_rank].name + ' ' + supporter.membership +
          ' subscription through ' + date(supporter.membership_through)));
        if (supporter.through > supporter.membership_through) details.append(node('p', 'Lifetime reward time paused.'));
      }
      if (supporter.weekly) {
        const until = supporter.membership ? supporter.membership_through : supporter.through;
        details.append(node('p', supporter.weekly + ' Aether per week through ' + date(until) +
          (supporter.next ? ' · Next credit ' + date(supporter.next) : '')));
      } else details.append(node('p', 'Your weekly Aether period has ended. Your badge is permanent.'));
    } else {
      details.append(icon('badge_supporter.webp'), node('h2', 'Supporter ranks'));
      if (user.payments) details.append(node('p', money(user.payments.cents) + ' in lifetime contributions'));
      else if (!preview) details.append(node('p', 'Payments are currently unavailable.'));
    }
    $('#record').replaceChildren(...[['online', 'All online'], ['pvp', 'Players only']].map(([key, title]) => {
      const record = node('div');
      record.append(node('strong', title));
      for (const stat of ['games','wins','kos','deaths']) {
        const cell = node('span', stat === 'kos' ? 'KOs' : stat);
        cell.prepend(node('b', number(stats[key]?.[stat] ?? 0)));
        record.append(cell);
      }
      return record;
    }));
    $('#sign-out').onclick = async event => {
      event.currentTarget.disabled = true;
      try {
        await signed('logout');
        location.replace('/sign-in/');
      } catch (error) {
        if (error.status === 401) return location.reload();
        message($('#account-alert'), error.message);
        $('#sign-out').disabled = false;
      }
    };
  }

  function afterAccess(requestedEmails = false) {
    const next = new URLSearchParams(location.search).get('next');
    const {index, kind} = planSelection();
    const plans = new URLSearchParams({rank:catalog.ranks[index].name, plan:kind});
    const destinations = new Map([['boards','/leaderboards/'], ['supporter',preview ? '/shop/?' + plans + '#supporter' : '/shop/#supporter'], ['aether','/shop/']]);
    const profile = requestedEmails || next === 'email' ? '/account/#email-preferences' : '/account/';
    location.replace(destinations.get(next) || profile);
  }
  async function offerReleaseEmails(mode) {
    const prompt = $('#release-prompt');
    if (!prompt?.showModal) return false;
    const yes = $('#request-news'), no = $('#decline-news');
    const choice = await new Promise(resolve => {
      yes.onclick = () => resolve(true);
      no.onclick = () => resolve(false);
      prompt.oncancel = event => { event.preventDefault(); resolve(false); };
      prompt.showModal();
    });
    yes.disabled = no.disabled = true;
    const details = $('#prompt-details');
    details.setAttribute('role', 'status');
    details.textContent = choice ? 'Requesting a confirmation email…' : 'Saving your choice…';
    let requested = false;
    try {
      const result = await signed('email_preferences', {
        release_emails:choice, prompt:mode === 'register' ? 'signup' : 'login'
      });
      if (!choice) {
        prompt.close();
        return false;
      }
      requested = result.release_emails.state === 'pending';
      details.textContent = requested ? 'Use the link in your email within 24 hours to confirm release emails.' :
        'Check Email preferences on your profile to see your current choice.';
    } catch (error) {
      if (error.status === 401) { location.reload(); return false; }
      details.textContent = 'We couldn’t save that choice. You can manage release emails in your profile.';
    }
    $('#prompt-heading').textContent = requested ? 'Check your inbox' : 'Email preferences';
    no.hidden = true;
    yes.disabled = false;
    yes.textContent = 'Continue';
    yes.focus();
    await new Promise(resolve => {
      yes.onclick = resolve;
      prompt.oncancel = resolve;
    });
    prompt.close();
    return requested;
  }
  function access() {
    if (user) return afterAccess();
    $('.loading').hidden = true;
    const form = $('#access'), fields = form.elements, alert = $('#access-error');
    const submit = $('#submit-access'), emailCode = $('#email-code'), dialog = $('#switch-session');
    const mode = $('[data-access][aria-current]').dataset.access;
    form.hidden = false;
    $('#local-notice').hidden = !local;
    $('#recover').hidden = mode === 'register' || local;
    if (offline) message(alert, offline);
    for (const tab of document.querySelectorAll('[data-access]')) {
      tab.search = location.search;
      tab.onclick = event => {
        if (submit.disabled || tab.dataset.access === mode) event.preventDefault();
      };
    }
    const verify = $('#verify-signup') || fields.setup_code.parentElement;
    const hint = $('#verification-hint');
    if (hint) hint.hidden = local;
    const codeStatus = $('#code-status') || alert;
    let resendTimer;
    fields.email.oninput = () => {
      if (verify.hidden) return;
      clearTimeout(resendTimer);
      fields.setup_code.value = '';
      fields.setup_code.required = false;
      fields.setup_code.disabled = verify.hidden = true;
      if (hint) hint.hidden = local;
      emailCode.disabled = false;
      submit.textContent = 'Create account';
      message(alert, '');
    };
    async function sendCode() {
      const address = fields.email.value.trim();
      emailCode.disabled = fields.email.readOnly = submit.disabled = true;
      message(alert, '');
      message(codeStatus, 'Sending your code…');
      try {
        const sent = await request('setup_code', {email:address});
        fields.setup_code.value = '';
        message(codeStatus, 'Enter the six-digit code sent to ' + address + '. It expires in ' + sent.minutes + ' minutes.');
        emailCode.textContent = 'Resend available in a minute';
        resendTimer = setTimeout(() => {
          emailCode.textContent = 'Resend code';
          emailCode.disabled = false;
        }, 60000);
      } catch (error) {
        message(codeStatus, 'Use the latest code for ' + address + '.');
        message(alert, error.message);
        emailCode.textContent = 'Resend code';
        emailCode.disabled = false;
      } finally {
        fields.email.readOnly = submit.disabled = false;
        fields.setup_code.focus();
      }
    }
    emailCode.onclick = sendCode;
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      message(alert, '');
      const input = Object.fromEntries(new FormData(form));
      if (mode === 'register') Object.assign(input, {character:'0000000', spellbook:'fire', loadouts:{}});
      fields.email.readOnly = true;
      try {
        let result;
        try { result = await request(mode, input); }
        catch (error) {
          if (!error.data?.switch_from) throw error;
          dialog.returnValue = 'cancel';
          dialog.showModal();
          await new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
          if (dialog.returnValue !== 'switch') return;
          result = await request(mode, {...input, switch_from:error.data.switch_from});
        }
        form.reset();
        try { user = await request('me', identity(result)); }
        catch (error) {
          if (error.status === 401) throw Error('Allow cookies for Wizard Showdown, then sign in again.');
          throw error;
        }
        afterAccess(result.offer_release_emails && await offerReleaseEmails(mode));
      } catch (error) {
        if (mode === 'register' && error.data?.setup_required) {
          const initial = verify.hidden;
          if (hint) hint.hidden = true;
          if (!error.data.email_otp) {
            fields.setup_code.maxLength = 128;
            fields.setup_code.inputMode = 'text';
            fields.setup_code.removeAttribute('pattern');
            emailCode.textContent = 'Email me a code';
          }
          fields.setup_code.required = true;
          fields.setup_code.disabled = verify.hidden = false;
          emailCode.hidden = !error.data.can_email;
          submit.textContent = 'Verify and create account';
          if (initial && error.data.email_otp && error.data.can_email) return await sendCode();
          fields.setup_code.focus();
          fields.setup_code.select();
        }
        message(alert, error.message);
      } finally { fields.email.readOnly = submit.disabled = false; }
    };
  }

  function boards() {
    const status = $('#board-message'), table = $('#board-data');
    let metric = 'wins', page = 0, revision = 0;
    async function load(index) {
      const ticket = ++revision;
      table.hidden = true;
      if (offline) return message(status, offline, button('Retry', () => location.reload()));
      if (!user) return message(status, 'Sign in to see the rankings and your own standing.',
        link('Sign in', '/sign-in/?next=boards'));
      message(status, 'Loading rankings…');
      try {
        const data = await signed('me', {leaderboard:metric, page:index});
        if (ticket !== revision) return;
        if (!data.total) return message(status, 'No ranked matches yet. Finish an online match without bots to take a spot.');
        page = data.page;
        $('#entries').replaceChildren(...data.entries.map(entry => {
          const row = node('tr', '', entry.mine ? 'me' : '');
          const ratio = entry.deaths ? (entry.kos / entry.deaths).toFixed(2) : (entry.kos ? '∞' : '0.00');
          const values = ['#' + entry.place, entry.username + (entry.mine ? ' (you)' : ''), entry.wins,
            entry.kos, ratio, entry.games];
          values.forEach((text,i) => {
            const cell = node('td', text, i === {wins:2,kos:3,ratio:4}[metric] ? 'score' : '');
            cell.dataset.label = $('#board-data th:nth-child(' + (i+1) + ')').textContent;
            row.append(cell);
          });
          return row;
        }));
        $('#standing').textContent = data.me ? 'Your rank · #' + data.me.place + ' of ' + data.total :
          'Finish an online match without bots to earn a rank.';
        $('#prev').disabled = !page;
        $('#next').disabled = (page + 1) * 7 >= data.total;
        $('#page').textContent = 'Page ' + (page + 1) + ' of ' + Math.ceil(data.total/7);
        table.hidden = false;
        message(status, '');
      } catch (error) {
        if (ticket === revision) message(status, error.message, button('Refresh', () => location.reload()));
      }
    }
    document.querySelectorAll('[data-metric]').forEach(tab => tab.onclick = () => {
      metric = tab.dataset.metric;
      select('metric', metric);
      load(0);
    });
    $('#prev').onclick = () => load(page-1);
    $('#next').onclick = () => load(page+1);
    load(0);
  }

  function shop() {
    const initial = planSelection();
    let rank = initial.index, lifetime = initial.kind === 'permanent', cycle = lifetime ? 'monthly' : initial.kind, selected;
    let order, checkoutURL, busy = false, poll, checks = 0;
    const review = $('#review'), status = $('#order-status');
    const sandbox = () => Boolean(preview && user?.sandbox_checkout && !user.unlimited_aether);
    const billing = () => !preview && !user?.unlimited_aether && api &&
      user?.payments?.mode === (local ? 'sandbox' : 'live') ? user.payments : null;
    const live = () => billing()?.mode === 'live';
    const supporter = () => location.hash === '#supporter';
    const ranks = () => user?.supporter?.ranks || catalog.ranks;
    const previous = () => user?.supporter?.permanent_rank ?? -1;
    const period = () => lifetime ? 'permanent' : cycle;
    const term = kind => ({permanent:' once', monthly:'/month', annual:'/year'})[kind];
    const label = kind => ({permanent:'Lifetime', monthly:'Monthly', annual:'Annual'})[kind];
    function signInLink() {
      const query = supporter() ? {next:'supporter'} : {next:'aether'};
      if (preview && supporter()) Object.assign(query, {rank:ranks()[rank].name, plan:period()});
      return '/sign-in/?' + new URLSearchParams(query);
    }

    // When an upgrade is eligible, the service quotes the exact item for this pair of ranks.
    function quote(i, kind) {
      const tier = ranks()[i];
      for (const [offer, item] of Object.entries(user?.supporter?.offers || {})) {
        if (item.kind === kind && item.rank === i) return {...item, offer};
      }
      return {kind, enabled:false, cents:kind === 'permanent' ? tier.price : tier[kind],
        months:tier.months, weekly:kind === 'permanent' ? tier.permanent_weekly : tier.weekly};
    }
    function purchase(choice, enabled, title, unavailable) {
      if (!user && !offline) return link('Sign in', signInLink(), 'quiet');
      const active = (sandbox() || billing()) && enabled && !busy && !order;
      const action = button(active ? title : unavailable || (order || busy ? 'Order pending' : 'Unavailable'), () => {
        selected = choice;
        $('#review-player').textContent = 'For ' + user.profile.username + (live() ? '' : ' · Test account');
        $('#review .eyebrow').textContent = live() ? 'Xsolla checkout' : 'Sandbox checkout';
        $('#test-only').hidden = live();
        $('#review-price').textContent = choice.name + ' · ' + choice.price + ' USD before tax';
        $('#review-terms').textContent = choice.terms;
        review.showModal();
      });
      action.disabled = !active;
      return action;
    }
    function packs() {
      $('#packs').replaceChildren(...(user?.pack_preview || catalog.packs).map(pack => {
        const {sku, base_aether:base, aether:total, usd_cents:cents} = pack;
        const extra = total - base;
        const card = node('article', '', 'pack frame' + (extra ? ' featured' : ''));
        const details = extra ? number(base) + ' + ' + number(extra) + ' free' : 'One-time purchase';
        const title = number(total) + ' Aether';
        const choice = {name:title, price:money(cents) + ' once', terms:details + '. Adds ' + title + ' in total.',
          body:{sku, cents, total}, support:false};
        card.append(icon(sku + '.webp'), node('h3', title), node('p', details, extra ? 'gift' : 'hint-text'));
        const row = node('div', '', 'price-line');
        row.append(node('strong', money(cents)), purchase(choice, sandbox() || billing()?.packs, 'Buy pack'));
        card.append(row);
        return card;
      }));
    }
    function plans() {
      select('type', lifetime ? 'permanent' : 'subscription');
      $('#period').hidden = lifetime;
      select('period', cycle);
      $('#saving').textContent = 'Save 2 months';
      const current = previous(), kind = period();
      const upgrading = lifetime && current >= 0;
      const tiers = ranks(), tier = tiers[rank], choice = quote(rank, kind);
      const member = user?.supporter?.membership;
      const savings = money(tier.monthly * 12 - tier.annual);
      const description = lifetime ?
        (upgrading ? 'You own Lifetime ' + tiers[current].name + '. Upgrade for the difference and add reward time.' :
          'Pay once. Keep the badge forever. Weekly Aether lasts for the months shown.') :
        (cycle === 'annual' ? 'Get 12 months for the price of 10. Your plan renews yearly until canceled.' :
          'Your badge and weekly Aether last while you subscribe. Renews monthly until canceled.');
      $('#plan-info').textContent = description;
      $('#tiers').replaceChildren(...tiers.map((tier,i) => {
        const item = quote(i, kind), owned = lifetime && i <= current;
        const title = owned ? (i === current ? 'Owned' : 'Included') :
          (upgrading ? '+' : '') + money(item.cents) + term(kind);
        const el = button('', () => {
          rank = i;
          updatePlanURL();
          render();
          $('#tiers').children[i].focus({preventScroll:true});
        }, 'tier');
        el.setAttribute('aria-pressed', String(i === rank));
        el.append(badge(tier), node('strong', tier.name), node('span', title),
          node('span', number(item.weekly) + ' / week', 'gift'));
        if (lifetime) el.append(node('span', (upgrading && !owned ? '+' : '') + item.months +
          (item.months === 1 ? ' month' : ' months')));
        else if (kind === 'annual') el.append(node('span', 'Save ' + money(tier.monthly*12 - tier.annual), 'bonus'));
        return el;
      }));
      $('#compare-title').textContent = tier.name + ' · Compare benefits';
      $('#compare').replaceChildren(...['permanent','monthly','annual'].map(method => {
        const item = quote(rank, method);
        const permanent = method === 'permanent', owned = permanent && rank <= current;
        const cell = node('div', '', method === kind ? 'chosen' : '');
        const title = label(method) + (permanent && !owned && current >= 0 ? ' upgrade' : '');
        const price = owned ? (rank === current ? 'Owned' : 'Included') : money(item.cents) + term(method);
        const duration = permanent ? (owned ? 'original reward period' : (current >= 0 ? 'extra time' : 'reward period')) : '';
        cell.append(node('h4', title), node('strong', price), node('p', item.weekly + ' Aether / week', 'gift'),
          node('p', permanent ? item.months + (item.months === 1 ? ' month' : ' months') + ' · ' + duration : 'While subscribed'),
          node('p', permanent ? 'Permanent badge' : 'Active subscriber badge'));
        if (method === 'annual') cell.append(node('p', 'Save ' + savings + ' vs 12 monthly payments', 'bonus'));
        return cell;
      }));
      const price = money(choice.cents) + term(kind);
      const title = label(kind) + ' ' + tier.name + (upgrading && rank > current ? ' upgrade' : '');
      const terms = lifetime ?
        'Permanent badge. ' + choice.weekly + ' Aether per week for ' + choice.months + (upgrading ? ' additional' : '') +
          (choice.months === 1 ? ' month.' : ' months.') + (member ? ' Reward time starts after your subscription.' : '') :
        'Renews ' + (cycle === 'monthly' ? 'monthly' : 'yearly') + ' until canceled. ' + choice.weekly +
        ' Aether per week while subscribed. Unused Lifetime reward time pauses.';
      const selection = {name:title, price, terms, body:{offer:choice.offer,cents:choice.cents}, support:true};
      const unavailable = lifetime && current >= rank ? 'Already included' : !lifetime && member ? 'Already subscribed' : '';
      let summary = unavailable || title + ' · ' + price;
      if (!unavailable && member && lifetime) summary += ' · Reward time starts after your subscription.';
      if (member && !lifetime) summary = 'Current plan · ' + tiers[user.supporter.membership_rank].name + ' ' + member +
        ' through ' + date(user.supporter.membership_through) + '. Only one subscription can be active.';
      $('#plan-choice').replaceChildren(node('strong', summary), purchase(selection, choice.enabled,
        upgrading ? 'Upgrade' : lifetime ? 'Buy Lifetime' : 'Subscribe', unavailable));
    }
    async function manage() {
      if (busy) return;
      busy = true;
      const popup = window.open('about:blank', '_blank');
      if (popup) popup.opener = null;
      try {
        const {url} = await signed('membership_manage');
        if (!url.startsWith('https://subscriptions-user-account.xsolla.com/?')) throw Error('Invalid account link.');
        if (popup && !popup.closed) popup.location.replace(url);
        else location.assign(url);
      } catch (error) {
        if (popup && !popup.closed) popup.close();
        message(status, error.message);
      } finally { busy = false; }
    }
    function memberships() {
      const state = billing();
      const section = $('#membership-view');
      section.hidden = !state || !supporter() || !(state.manage || Object.keys(state.plans).length || state.cents);
      if (section.hidden) return;
      const row = node('div', '', 'actions');
      section.replaceChildren(node('h2', '✦ Supporter'), node('p', money(state.cents) + ' in lifetime contributions', 'gift'));
      if (state.membership) {
        section.append(node('p', 'Supporter badge active through ' + date(state.through) + '. Manage renewals and cancellation in Xsolla.'));
      } else if (Object.keys(state.plans).length) {
        section.append(node('p', 'Wear a Supporter badge while subscribed. Each payment counts toward lifetime ranks. No recurring Aether.'),
          node('p', 'Renews automatically until canceled. Manage your plan here through Xsolla.', 'hint-text'));
        for (const kind of ['monthly','annual']) {
          const cents = state.plans[kind];
          if (!cents) continue;
          const price = money(cents) + term(kind);
          const choice = {name:'Supporter',price,body:{sku:kind,cents},support:true,
            terms:'Renews automatically at ' + price + ' before tax until canceled. Your badge lasts through the paid period. No recurring Aether.'};
          row.append(purchase(choice, true, price));
        }
      }
      if (state.manage) row.append(button('Manage billing', manage, 'quiet'));
      section.append(row);
    }
    function render() {
      wallet();
      memberships();
      if (!user) $('.sign').href = signInLink();
      select('shop', supporter() ? 'supporter' : 'aether');
      $('#pack-view').hidden = supporter();
      // Legacy offer selection belongs only to the loopback checkout fixture.
      $('#plan-view').hidden = !supporter() || !preview;
      $('#rank-view').hidden = !supporter() || preview;
      const notice = $('#shop-status');
      if (offline) message(notice, 'Payments are currently unavailable. ' + offline, button('Retry', () => location.reload(), 'quiet'));
      else if (billing() && !live()) message(notice, 'Sandbox · Test cards only. No real charges.');
      else if (live() && (supporter() ? Object.keys(billing().plans).length || billing().manage : billing().packs))
        message(notice, 'Review the total in Xsolla before you pay.');
      else if (sandbox()) {
        const enabled = Object.values(user.supporter?.offers || {}).some(item => item.enabled && item.kind === period());
        message(notice, 'Sandbox · Test cards only. No real charges.' +
          (supporter() && !enabled ? ' These plans are preview only.' : ''));
      } else if (!user && preview) message(notice, 'Test shop · Sign in with a local test account. No real charges.');
      else if (!user) message(notice, supporter() ? 'Sign in to check membership options.' : 'Sign in to buy Aether.');
      else if (user.unlimited_aether) message(notice, 'This account has unlimited Aether. Purchases are disabled.');
      else if (supporter() && live()) message(notice, 'Supporter subscriptions are currently unavailable.');
      else message(notice, 'Payments are currently unavailable.');
      if (!supporter()) packs();
      else if (preview) plans();
    }
    for (const key of ['shop','type','period']) {
      document.querySelectorAll('[data-' + key + ']').forEach(tab => tab.onclick = () => {
        if (key === 'shop') history.pushState(null, '', tab.dataset.shop === 'supporter' ? '#supporter' : location.pathname);
        if (key === 'type') lifetime = tab.dataset.type === 'permanent';
        if (key === 'period') cycle = tab.dataset.period;
        if (preview && supporter()) updatePlanURL();
        render();
      });
    }
    function updatePlanURL() {
      const params = new URLSearchParams({rank:ranks()[rank].name, plan:period()});
      history.replaceState(null, '', '?' + params + '#supporter');
    }
    window.addEventListener('hashchange', () => {
      if (supporter()) {
        const {index, kind} = planSelection();
        rank = index;
        lifetime = kind === 'permanent';
        cycle = lifetime ? 'monthly' : kind;
      }
      render();
    });
    $('#cancel-order').onclick = () => review.close();

    // Recover per-player references from the service, never from URL parameters or storage.
    function resumeOrder() {
      if (billing()) {
        const {pending, pending_pack:pack} = billing();
        if (pending.checkout) return {id:pending.checkout, name:'Supporter membership', support:true};
        if (pack.order) return {id:pack.order, name:'Aether pack', support:false};
        return;
      }
      if (!sandbox()) return;
      const pendingSupport = user.supporter?.pending;
      if (pendingSupport) return {id:pendingSupport.checkout, name:'Supporter purchase', support:true};
      const item = user.pack_preview.find(pack => pack.sku === user.pending_pack?.sku);
      if (item) return {id:user.pending_pack.order, name:number(item.aether) + ' Aether',
        pack:{sku:item.sku, cents:item.usd_cents, total:item.aether}, support:false};
    }
    // Correlate the return with this tab only. The popup loses its opener
    // before visiting Xsolla. No token, player or order data enters this channel.
    function checkoutWindow() {
      const tab = window.open('about:blank', '_blank');
      if (!tab) return null;
      tab.opener = null;
      try {
        const id = crypto.randomUUID();
        tab.sessionStorage.setItem('wsd-checkout-window', id);
        const channel = new BroadcastChannel('wsd-checkout-' + id);
        const expire = setTimeout(() => channel.close(), 30 * 60 * 1000);
        channel.onmessage = ({data}) => {
          if (data === 'return') {
            channel.postMessage('found');
          } else if (data === 'closing') {
            clearTimeout(expire);
            channel.close();
            // The browser game opens a separate shop window. Retire just
            // that intermediate window if the original match still exists.
            try {
              const game = window.opener;
              if (game && !game.closed && game.location.origin === location.origin &&
                  game.location.pathname === '/play/' && location.pathname === '/shop/') {
                game.focus();
                window.close();
                return;
              }
            } catch { /* The original tab navigated away. */ }
            window.focus();
            check();
          }
        };
      } catch { /* Private browsing can restrict storage. Keep checkout usable. */ }
      return tab;
    }
    function pending(text) {
      const controls = [button('Check order', () => { checks = 0; check(); }, 'quiet')];
      if (checkoutURL) {
        const retry = Object.assign(link('Open Xsolla', checkoutURL), {target:'_blank', rel:'noopener noreferrer'});
        retry.onclick = event => {
          const tab = checkoutWindow();
          if (tab) {
            event.preventDefault();
            tab.location.replace(checkoutURL);
          }
        };
        controls.push(retry);
      }
      message(status, text, ...controls);
    }
    async function check() {
      if (!order || busy || document.hidden) return;
      clearTimeout(poll);
      busy = true;
      try {
        const result = await signed(billing() ? 'payment_order' : order.support ? 'supporter_order' : 'sandbox_order',
          {...order.pack, order:order.id});
        if (result.order !== order.id) throw Error('Unable to confirm this order.');
        if (result.state === 'new') {
          pending('Waiting for payment confirmation.');
          if (++checks < 60) poll = setTimeout(check, 5000);
          return;
        }
        if (!['credited','expired','canceled'].includes(result.state)) throw Error('Order still unconfirmed.');
        const name = order.name;
        order = null;
        checkoutURL = null;
        message(status, result.state === 'credited' ? name + ' confirmed. Your account has been updated.' :
          'Order ' + result.state + '. No new rewards were added.');
        status.classList.toggle('received', result.state === 'credited');
        user = await signed('me', {shop:true});
        order = resumeOrder();
        if (order) {
          render();
          checks = 0;
          poll = setTimeout(check, 1000);
        }
      } catch (error) {
        if (error.status === 401) return location.reload();
        if (error.status === 400) order = null;
        if (order) pending(error.message);
        else message(status, error.message, button('Refresh', () => location.reload(), 'quiet'));
      } finally {
        busy = false;
        if (!order) render();
      }
    }
    $('#place-order').onclick = async () => {
      if (!selected || busy || order || !(sandbox() || billing())) return;
      const choice = selected;
      selected = null;
      busy = true;
      review.close();
      const popup = checkoutWindow();
      render();
      status.classList.remove('received');
      message(status, live() ? 'Preparing checkout…' : 'Creating your test order…');
      try {
        const result = billing() ? await signed('checkout', {...choice.body,mode:billing().mode}) :
          await signed(choice.support ? 'supporter_checkout' : 'sandbox_checkout', choice.body);
        const url = new URL(result.url);
        if (url.origin !== (live() ? 'https://secure.xsolla.com' : 'https://sandbox-secure.xsolla.com') || url.username || url.password || url.pathname !== '/paystation4/' ||
            !url.searchParams.get('token') || !result.order) throw Error('Invalid checkout response.');
        checkoutURL = url.href;
        order = {id:result.order, support:choice.support, pack:choice.support ? {} : choice.body, name:choice.name};
        checks = 0;
        pending('Waiting for payment confirmation. Return here after checkout.');
        if (popup && !popup.closed) popup.location.replace(checkoutURL);
        poll = setTimeout(check, 5000);
      } catch (error) {
        if (popup && !popup.closed) popup.close();
        if (error.status === 401) return location.reload();
        message(status, error.message, button('Refresh', () => location.reload(), 'quiet'));
      } finally {
        busy = false;
        render();
        status.scrollIntoView({block:'nearest'});
      }
    };
    order = resumeOrder();
    render();
    if (order) check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
  }

  async function start() {
    for (const el of document.querySelectorAll('.links a, .sign')) {
      if (!el.hash && location.pathname.startsWith(el.pathname)) el.setAttribute('aria-current','page');
    }
    if (!api && !$('.portal')) return;
    const content = $('.account,.access,.shop') ? fetch('/site/catalog.json', {cache:'no-cache'}).then(res => res.json()) : null;
    [user, catalog] = await Promise.all([current().catch(error => { offline = error.message; return null; }), content]);
    window.dispatchEvent(new CustomEvent("portal-ready", {detail:user?.generation || null}));
    showName();
    if ($('.account')) {
      if (!user) return location.replace('/sign-in/' + (location.hash === '#email-preferences' ? '?next=email' : location.search));
      if (discordReturn && user.discord) {
        const code = discordReturn.get('code'), state = discordReturn.get('state');
        discordReturn = null;
        try {
          if (!code || !state) throw Error('Link canceled. You can try again anytime.');
          user.discord = await signed('discord_link', {action:'finish', code, state});
        } catch (error) {
          message($('#discord-error'), error.message);
        }
      }
      showProfile();
      if (location.hash === '#discord-roles') $('#discord-roles')?.scrollIntoView();
      if (location.hash === '#email-preferences') $('#email-preferences')?.scrollIntoView();
    }
    if ($('.access')) access();
    if ($('.boards')) boards();
    if ($('.shop')) shop();
    // Refresh stale account pages after sign-out or a switch in a different tab.
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    window.addEventListener('focus', async () => {
      if (document.hidden || $('#submit-access')?.disabled || savingPreference || linking) return;
      const version = preferenceVersion;
      try {
        const latest = await current();
        if (version !== preferenceVersion) return;
        if (latest?.generation !== user?.generation || latest?.player !== user?.player) return location.reload();
        if (latest && $('.account')) { user = latest; showProfile(); }
      } catch { /* Leave the page intact on temporary loss of connectivity. */ }
    });
  }
  start().catch(() => {
    const root = $('.portal .wrap');
    if (root) root.replaceChildren(node('p', 'Couldn’t load this page.'), button('Try again', () => location.reload()));
  });
})();
