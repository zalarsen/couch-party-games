import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {PNG} from 'pngjs';

const origin = 'http://127.0.0.1:8128';
const browser = await chromium.launch();
const errors = [];
const newPage = async options => {
  const page = await browser.newPage(options);
  page.on('pageerror', error => errors.push(error.message));
  return page;
};
const text = (page, value) => page.getByText(value, {exact: true});
const button = (page, name) => page.getByRole('button', {name, exact: true});

try {
  const host = await newPage({viewport:{width:1280,height:900}});
  await host.goto(origin);
  await host.locator('#start-phone-room').click();
  const invite = host.locator('.phone-invite');
  await invite.waitFor();
  const url = await invite.getAttribute('href');
  const phones = [];
  for (const [color, name] of [['blue','BLUE'], ['teal','TEAL']]) {
    const phone = await newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
    await phone.goto(url);
    await phone.locator('#profile-open').click();
    await phone.locator('input[name=nickname]').fill(name);
    await phone.locator('select[name=color]').selectOption(color);
    await phone.locator('#profile-dialog button[value=save]').click();
    await text(host, name).waitFor();
    phones.push(phone);
  }
  const [one, two] = phones;
  await host.locator('.game[data-game=cafe]').click();
  const game = host.frameLocator('iframe');
  await button(game, 'Start campaign').click();
  await text(one, 'At Tickets').waitFor();
  await text(two, 'At Tickets').waitFor();
  const coat = one.locator('.cafe-coat select');
  assert.equal(await coat.inputValue(), '');
  assert.equal(await coat.locator('option').first().textContent(), 'Automatic · Blue');

  const floor = game.locator('.floor');
  const actualColor = async (selector, rgb) => {
    const sprite = floor.locator(selector);
    await sprite.evaluate((el, color) => {
      if (el.style.getPropertyValue('--cat-fur') !== color) throw new Error('Wrong cat color');
    }, '#' + rgb);
    const {data} = PNG.sync.read(await sprite.screenshot());
    const [r,g,b] = rgb.match(/../g).map(x=>parseInt(x,16));
    assert.ok(data.some((value, index) => index % 4 === 0 && value === r && data[index+1] === g &&
      data[index+2] === b), 'Cat sprite pixels include #' + rgb);
  };
  await actualColor('.worker-0', '7abaff');
  await actualColor('.worker-1', '65e7cb');
  await coat.selectOption('violet');
  await one.waitForFunction(() => document.querySelector('.cafe-coat span').style.backgroundColor === 'rgb(190, 153, 255)');
  await actualColor('.worker-0', 'be99ff');
  await coat.selectOption('');

  await button(one, '☕ Espresso').click();
  const stick = await one.locator('.cafe-stick').boundingBox();
  const client = await one.context().newCDPSession(one);
  const touch = (type, points) => client.send('Input.dispatchTouchEvent', {type, touchPoints:points});
  const center = {x:stick.x + stick.width / 2, y:stick.y + stick.height / 2};
  await touch('touchStart', [center]);
  await touch('touchMove', [{...center, x:center.x + 34}]);
  await text(one, 'Near Espresso bar').waitFor();
  await touch('touchEnd', []);
  await button(one, 'Use Espresso bar').tap();
  await button(one, 'Start pour').waitFor();
  await text(two, 'At Tickets').waitFor();
  console.log('Two real relay clients, default and overridden sprite colors, touch joystick, and station action passed.');

  for (const day of [3, 4]) {
    const page = await newPage({viewport:{width:1280,height:900}});
    await page.addInitScript(day => {
      localStorage.setItem('couch-oscar-cafe-v1', JSON.stringify({day, cash:200, adopted:[], served:0, catIndex:0, cats:[], upgradeLevels:[0,0,0,0]}));
    }, day);
    await page.goto(origin + '/Oscar%20Cafe/');
    await button(page, 'Continue campaign on this screen').click();
    const player = page.locator('#practice-0');
    await button(player, day === 3 ? '🍵 Honey Matcha' : '🧊 Iced Mocha').click();
    await button(player, 'Espresso bar').click();
    if (day === 3) {
      for (let i = 0; i < 8; i++) {
        await button(player, i % 2 ? 'Right →' : '← Left').click();
        await page.waitForTimeout(230);
      }
    } else {
      for (const ingredient of ['Chocolate', 'Espresso', 'Milk']) {
        const line = player.getByText(new RegExp(ingredient + ' · Target'));
        const [, amount] = (await line.textContent()).match(/Target (\d+) mL/);
        await player.locator('input[type=range]').fill(amount);
        await button(player, 'Add ' + ingredient.toLowerCase()).click();
      }
    }
    await button(player, 'Serve counter').click();
    await button(player, 'Serve order').click();
    await text(page, '✓  Order served').waitFor();
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('Both late-shift minigames completed in the built site.');
} finally {
  await browser.close();
}
