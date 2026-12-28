// Run from the project root. Only a temporary SQLite database and fake gateways are used.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import Module, { createRequire } from 'node:module'
import ts from 'typescript'
const load = createRequire(import.meta.url)
const root = path.resolve(import.meta.dirname, '..')
const src = (name) => path.join(root, 'src', name)
const secret = () => randomBytes(32).toString('hex')
const dir = fs.mkdtempSync(path.join(tmpdir(), 'kk-checkout-'))
const origin = 'https://example.invalid'
const messages = []
let db

async function test() {
  const schema = fs
    .readFileSync(path.join(root, 'prisma/schema.prisma'), 'utf8')
    .replace(/provider\s*=\s*"postgresql"/, 'provider = "sqlite"')
    .replace(/\s*directUrl\s*=.*\n/, '\n')
    .replace('generator client {', 'generator client {\n  output = "./testclient"')
  assert.match(schema, /provider = "sqlite"/)
  fs.writeFileSync(path.join(dir, 'schema.prisma'), schema)
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir')
  Object.assign(process.env, {
    DATABASE_URL: 'file:' + path.join(dir, 'checkout.db'),
    DIRECT_URL: '',
    REDIS_URL: '',
    JWT_SECRET: secret(),
    OTP_SECRET: secret(),
    CHECKPOINT_DISABLE: '1',
    PRISMA_GENERATE_SKIP_AUTOINSTALL: 'true',
    SMS_GATEWAY_URL: origin + '/sms',
    EMAIL_GATEWAY_URL: origin + '/email',
    SMS_GATEWAY_TOKEN: '',
    EMAIL_GATEWAY_TOKEN: '',
  })
  for (const args of [['generate'], ['db', 'push', '--skip-generate']]) {
    execFileSync(
      process.execPath,
      [load.resolve('prisma/build/index.js'), ...args, '--schema', 'schema.prisma'],
      { cwd: dir, stdio: 'pipe' },
    )
  }
  const { PrismaClient } = load(path.join(dir, 'testclient'))
  db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL })
  const resolve = Module._resolveFilename
  Module._resolveFilename = function (name, ...args) {
    return resolve.call(this, name.startsWith('@/') ? src(name.slice(2)) : name, ...args)
  }
  load.extensions['.css'] = () => {}
  load.extensions['.tsx'] = load.extensions['.ts'] = function (mod, file) {
    mod._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        fileName: file,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    )
  }
  load.cache[src('lib/db.ts')] = { loaded: true, exports: { db } }
  load.cache[src('lib/cache.ts')] = {
    loaded: true,
    exports: { invalidateCacheByPrefix: async () => {}, invalidateCache: async () => {} },
  }
  global.fetch = async (url, init) => {
    assert.ok([origin + '/sms', origin + '/email'].includes(url))
    messages.push(JSON.parse(init.body))
    return Response.json({ success: true })
  }
  const { NextRequest } = load('next/server')
  let fixtureClient = 0
  async function call(route, method, body, status, cookie = '', id = '') {
    const req = new NextRequest(origin + '/api/' + route.replace('[id]', id), {
      method,
      body: JSON.stringify(body),
      headers: { origin, host: new URL(origin).host, cookie, 'Content-Type': 'application/json', 'cf-connecting-ip': '192.0.2.' + (++fixtureClient) },
    })
    const res = await load(src('app/api/' + route.split('?')[0] + '/route.ts'))[method](req, {
      params: Promise.resolve({ id }),
    })
    const json = await res.json()
    assert.equal(
      res.status,
      status,
      method +
        ' ' +
        route +
        ' got ' +
        res.status +
        ' ' +
        (json.error || '') +
        ' ' +
        JSON.stringify(json.errors || {}),
    )
    return { ...json, cookie: res.headers.get('set-cookie')?.split(';')[0] }
  }

  const { districts, addressPayload, addressLine } = load(src('lib/checkout-address'))
  assert.equal(new Set(districts).size, 64)
  const address = {
    name: 'রিমা আক্তার',
    phone: '০১৭১২৩৪৫৬৭৮',
    district: 'Bandarban',
    upazila: 'Bandarban Sadar',
    addressDetail: 'বাড়ি ৫, সড়ক ৩',
    isDefault: true,
  }
  const category = await db.category.create({ data: { name: 'Grocery', slug: 'grocery' } })
  const product = await db.product.create({
    data: { name: 'Honey', slug: 'honey', price: 420, stock: 30, categoryId: category.id },
  })
  const productId = product.id
  const guest = {
    guestName: address.name,
    guestPhone: address.phone,
    guestAddress: addressLine(address),
    expectedTotal: 540,
    paymentMethod: 'cod',
    items: [{ productId, quantity: 1 }],
    clientRequestId: secret(),
    receiptSecret: secret(),
  }
  await call('orders', 'POST', { ...guest, expectedTotal: 420 }, 409)
  await call('orders', 'POST', { ...guest, guestPhone: '0000' }, 400)
  const gateway = process.env.SMS_GATEWAY_URL
  delete process.env.SMS_GATEWAY_URL
  const receipt = await call('orders', 'POST', guest, 201)
  await call('auth/register/send', 'POST', { phone: guest.guestPhone }, 503)
  process.env.SMS_GATEWAY_URL = gateway
  assert.equal(receipt.data.guestPhone, '01712345678')
  assert.equal(receipt.data.orderStatus, 'pending')
  assert.ok(receipt.cookie)
  assert.ok(!('guestAccessTokenHash' in receipt.data))
  assert.equal(messages.length, 0)
  assert.equal((await call('orders', 'POST', guest, 200)).deduplicated, true)
  await call('orders', 'POST', { ...guest, receiptSecret: secret() }, 409)
  assert.equal((await db.product.findUnique({ where: { id: productId } })).stock, 29)
  await call('orders/[id]', 'GET', undefined, 404, '', receipt.data.id)
  await call('orders/[id]', 'GET', undefined, 200, receipt.cookie, receipt.data.orderNumber)
  const admin = await db.user.create({ data: { role: 'admin' } })
  const adminCookie =
    'auth_token=' + (await load(src('lib/auth')).generateToken(admin.id, admin.sessionVersion))
  const pendingOrders = async () => {
    const result = await call('orders?orderStatus=pending&limit=50', 'GET', undefined, 200, adminCookie)
    return load(src('lib/api')).extractItems(result)
  }
  const pending = await pendingOrders()
  assert.equal(pending.length, 1)
  assert.equal(pending[0].id, receipt.data.id)
  assert.equal(pending[0].guestPhone, '01712345678')
  assert.equal(pending[0].deliveryLabel.phone, pending[0].guestPhone)
  assert.match(pending[0].guestAddress, /Bandarban/)
  await call('orders/[id]', 'PUT', { orderStatus: 'confirmed' }, 200, adminCookie, receipt.data.id)
  assert.equal((await pendingOrders()).length, 0)
  assert.equal(
    (await call('orders/[id]', 'GET', undefined, 200, receipt.cookie, receipt.data.id)).data.orderStatus,
    'confirmed',
  )
  console.log(
    'PASS guest COD without OTP, price, Bengali digits, stock, retries, receipt access and admin confirmation',
  )

  const online = { ...guest, paymentMethod: 'online', clientRequestId: secret(), receiptSecret: secret() }
  await call('orders', 'POST', online, 400)
  await db.siteConfig.create({ data: { key: 'enableOnlinePayment', value: 'true', group: 'payment' } })
  const prepaid = await call('orders', 'POST', online, 201)
  await call('payments/sslcommerz/initiate', 'POST', { orderId: prepaid.data.id }, 403)
  await load(src('lib/payment-sync')).recordPaymentEvent({
    orderId: prepaid.data.id,
    event: 'test',
    status: 'VALID',
    amount: 540,
    validation: { status: 'VALID' },
  })
  const checked = await call('orders/[id]', 'GET', undefined, 200, prepaid.cookie, prepaid.data.id)
  assert.equal(checked.data.paymentStatus, 'paid')
  assert.equal(checked.data.orderStatus, 'pending')
  console.log('PASS simulated paid guest order awaits staff confirmation')

  const sessionId = 'session_' + secret()
  await db.cartItem.create({ data: { productId, sessionId, quantity: 2 } })
  const signup = {
    phone: address.phone,
    name: address.name,
    email: 'customer@example.invalid',
    password: 'sample-test-password',
    sessionId,
  }
  await call('auth/register', 'POST', signup, 400)
  await call('auth/register/send', 'POST', { phone: signup.phone }, 200)
  await call('auth/register/send', 'POST', { phone: signup.phone }, 429)
  const code = () => messages.at(-1).message.match(/\d{6}/)[0]
  const account = await call(
    'auth/register',
    'POST',
    { ...signup, code: code().replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) },
    201,
  )
  assert.equal(account.data.user.isVerified, true)
  const userId = account.data.user.id
  assert.equal((await db.cartItem.findFirst({ where: { userId } })).quantity, 2)
  await call('users/[id]', 'PUT', { role: 'admin' }, 403, account.cookie, userId)
  await call('users/[id]', 'PUT', { email: 'new-test-email@example.invalid' }, 403, account.cookie, userId)
  assert.equal((await db.user.findUnique({ where: { id: userId } })).role, 'customer')
  assert.notEqual((await db.user.findUnique({ where: { id: userId } })).email, 'new-test-email@example.invalid')
  const saved = await call('addresses', 'POST', { ...addressPayload(address), userId }, 201, account.cookie)
  const edited = await call(
    'addresses/[id]',
    'PUT',
    { ...addressPayload({ ...address, addressDetail: 'রোড ৪, বাসা ৬', postalCode: '৪৬০০' }), userId },
    200,
    account.cookie,
    saved.data.id,
  )
  assert.equal(edited.data.postalCode, '4600')
  const unchanged = await call(
    'users/[id]',
    'PUT',
    { phone: address.phone, name: 'রিমা' },
    200,
    account.cookie,
    userId,
  )
  assert.equal(unchanged.data.isVerified, true)
  const member = { userId, addressId: saved.data.id, items: guest.items, paymentMethod: 'cod', buyNow: true }
  const quick = await call('orders', 'POST', member, 201, account.cookie)
  assert.match(quick.data.guestAddress, /Bandarban/)
  assert.match(quick.data.guestAddress, /বাসা ৬/)
  assert.doesNotMatch(quick.data.guestAddress, /__BDMETA__/)
  assert.equal(await db.cartItem.count({ where: { userId } }), 1)
  await db.coupon.create({
    data: {
      code: 'SAVE',
      type: 'percentage',
      value: 10,
      minOrder: 500,
      validFrom: new Date(0),
      validTo: new Date(Date.now() + 86400000),
    },
  })
  await call('orders', 'POST', { ...member, couponCode: 'SAVE' }, 400, account.cookie)
  const full = await call(
    'orders',
    'POST',
    { ...member, items: [{ productId, quantity: 2 }], buyNow: false, couponCode: 'SAVE', expectedTotal: 896 },
    201,
    account.cookie,
  )
  assert.equal(full.data.totalAmount, 896)
  assert.equal(await db.cartItem.count({ where: { userId } }), 0)
  const freeDelivery = await call('orders', 'POST', { ...member, items: [{ productId, quantity: 5 }], expectedTotal: 2100 }, 201, account.cookie)
  assert.equal(freeDelivery.data.deliveryCharge, 0)
  console.log(
    'PASS signup OTP, resend cooldown, cart merge, saved address, Buy now, free shipping and coupon recalculation',
  )

  await call('auth/forgot-password', 'POST', { identifier: signup.email }, 200)
  assert.equal(messages.at(-1).to, signup.email)
  const password = 'changed-password'
  await call('auth/reset-password', 'POST', { identifier: signup.email, code: code(), password }, 200)
  await call('addresses', 'GET', undefined, 401, account.cookie)
  await db.cartItem.create({ data: { productId, userId, quantity: 1 } })
  await db.cartItem.create({ data: { productId, sessionId, quantity: 2 } })
  await call('auth/login', 'POST', { identifier: signup.phone, password, sessionId }, 200)
  assert.equal((await db.cartItem.findFirst({ where: { userId } })).quantity, 3)
  assert.equal(await db.cartItem.count({ where: { sessionId } }), 0)
  await call('auth/login', 'POST', { identifier: signup.email, password }, 200)
  console.log('PASS email recovery, session expiry and login by phone or email')

  const { createElement: h } = load('react')
  const { renderToStaticMarkup } = load('react-dom/server')
  const { QueryClient, QueryClientProvider } = load('@tanstack/react-query')
  const store = load(src('lib/store')).useAppStore
  const client = new QueryClient()
  client.setQueryData(['checkout-addresses', userId], [saved.data])
  const render = (page) =>
    renderToStaticMarkup(
      h(QueryClientProvider, { client }, h(load(src('components/pages/' + page + 'Page')).default)),
    )
  for (const language of ['en', 'bn']) {
    const bn = language === 'bn'
    Object.assign(store.getInitialState(), {
      user: null,
      isAuthenticated: false,
      language,
      cartItems: [{ ...product, productId, productName: product.name, quantity: 1 }],
    })
    assert.ok(render('Cart').includes(bn ? 'আপনার কার্ট' : 'Shopping cart'))
    const page = render('Checkout')
    const choices = page.match(/<select[^>]+name="district"[^>]*>(.*?)<\/select>/s)?.[1]
    assert.ok(choices)
    const labels = [...choices.matchAll(/<option [^>]*>(.*?)<\/option>/g)].slice(1).map(match => match[1])
    assert.equal(labels.length, 64)
    assert.equal(new Set(labels).size, 64)
    for (const label of labels) assert.match(label, bn ? /[\u0980-\u09ff]/ : /[a-z]/i)
    assert.ok(page.includes(bn ? 'যোগাযোগ ও ঠিকানা' : 'Contact &amp; address'))
    assert.ok(!/OTP|verification code|ভেরিফিকেশন কোড/i.test(page))
    assert.ok(render('Login').includes(bn ? 'লগইন করুন' : 'Sign in'))
    assert.ok(render('Register').includes(bn ? 'মোবাইল নম্বর যাচাই করুন' : 'Verify mobile number'))
    assert.ok(render('ForgotPassword').includes(bn ? 'পাসওয়ার্ড রিসেট' : 'Reset password'))
    const noAddress = { ...account.data.user, id: 'without-address' }
    client.setQueryData(['checkout-addresses', noAddress.id], [])
    Object.assign(store.getInitialState(), { user: noAddress, isAuthenticated: true })
    assert.ok(render('Checkout').includes('name="district"'))
    Object.assign(store.getInitialState(), { user: account.data.user, isAuthenticated: true })
    assert.ok(render('Checkout').includes(bn ? 'দ্রুত অর্ডার' : 'Quick order'))
    Object.assign(store.getInitialState(), {
      user: null,
      isAuthenticated: false,
      pageParams: { orderId: receipt.data.id },
    })
    client.setQueryData(['receipt', undefined, receipt.data.id], receipt.data)
    assert.ok(render('OrderConfirmation').includes(receipt.data.orderNumber))
    store.getInitialState().pageParams = {}
  }
  client.clear()
  console.log('PASS English and Bengali cart, A/C checkout, login, signup and password reset rendering')
}
test()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await db?.$disconnect()
    fs.rmSync(dir, { recursive: true, force: true })
  })
