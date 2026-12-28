import assert from 'node:assert/strict'
import { matchesPaymentValidation, safeGatewayUrl } from '../src/lib/payment-verification.ts'
import { uploadFolder, validUploadSignature } from '../src/lib/upload-validation.ts'
import { validateStrongPassword } from '../src/lib/validation.ts'
import { getPaginationParams } from '../src/lib/utils.ts'
import { calculateShipping } from '../src/lib/shipping.ts'

const expected = { transactionId: 'test-transaction', orderId: 'test-order', amount: 540, validationId: 'test-validation' }
const valid = { status: 'VALIDATED', tran_id: expected.transactionId, value_a: expected.orderId, val_id: expected.validationId, currency_type: 'BDT', currency_amount: '540.00', risk_level: '0' }
assert.equal(matchesPaymentValidation(valid, expected), true)
for (const fields of [
  { tran_id: 'unrelated-test-id' }, { value_a: 'other-test-order' }, { val_id: 'other-validation' },
  { currency_type: 'USD' }, { currency_amount: '539.99' }, { currency_amount: null }, { risk_level: '1' }, { status: 'FAILED' },
]) assert.equal(matchesPaymentValidation({ ...valid, ...fields }, expected), false)
assert.equal(matchesPaymentValidation(null, expected), false)
assert.equal(safeGatewayUrl('https://sandbox.sslcommerz.com/example', 'https://sandbox.sslcommerz.com'), true)
assert.equal(safeGatewayUrl('https://example.invalid/', 'https://sandbox.sslcommerz.com'), false)
assert.equal(safeGatewayUrl('http://sandbox.sslcommerz.com/example', 'https://sandbox.sslcommerz.com'), false)
assert.equal(uploadFolder('product-images'), 'product-images')
assert.equal(uploadFolder('..'), null)
assert.equal(uploadFolder('nested/folder'), null)
assert.equal(uploadFolder(null), 'general')
assert.equal(await validUploadSignature(new File([new Uint8Array([255,216,255,0,0,0,0,0])], 'sample.jpg',{type:'image/jpeg'})), true)
assert.equal(await validUploadSignature(new File(['non-image sample'], 'sample.jpg',{type:'image/jpeg'})), false)
assert.equal(validateStrongPassword('short'), 'Password must be at least 12 characters')
assert.equal(validateStrongPassword('a'.repeat(72)), null)
assert.notEqual(validateStrongPassword('a'.repeat(73)), null)
assert.notEqual(validateStrongPassword('ক'.repeat(25)), null)
assert.equal(getPaginationParams(new URL('https://example.invalid/?limit=1000000')).limit,100)
assert.equal(getPaginationParams(new URL('https://example.invalid/?limit=200'),200).limit,200)
assert.equal(getPaginationParams(new URL('https://example.invalid/?page=999999999')).page,10000)
assert.equal(calculateShipping([{unit:'১ কেজি',quantity:1}],400),120)
assert.equal(calculateShipping([{unit:'২ কেজি',quantity:2}],1600),180)
assert.equal(calculateShipping([{unit:'১ কেজি',quantity:5}],2000),0)
console.log('Security regression fixtures: 29 assertions passed.')
