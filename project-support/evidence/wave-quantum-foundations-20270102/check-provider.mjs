import assert from 'node:assert/strict';
import {
  createPrivateKey, createPublicKey, decapsulate, encapsulate,
  generateKeyPairSync, sign, verify,
} from 'node:crypto';

function interchange(type) {
  const source = generateKeyPairSync(type);
  // Exercise the provider's standard key envelope codecs in memory.
  const publicKey = createPublicKey({
    key: source.publicKey.export({ format: 'der', type: 'spki' }),
    format: 'der', type: 'spki',
  });
  const privateKey = createPrivateKey({
    key: source.privateKey.export({ format: 'der', type: 'pkcs8' }),
    format: 'der', type: 'pkcs8',
  });
  assert.equal(publicKey.asymmetricKeyType, type);
  assert.equal(privateKey.asymmetricKeyType, type);
  return { publicKey, privateKey, originalPublicKey: source.publicKey };
}

const kemType = 'ml-kem-768';
const kem = interchange(kemType);
const { sharedKey, ciphertext } = encapsulate(kem.publicKey);
assert.equal(ciphertext.length, 1088);
assert.equal(sharedKey.length, 32);
assert.deepEqual(decapsulate(kem.privateKey, ciphertext), sharedKey);
console.log(kemType, 'encapsulation and key envelope round-trips PASS');

const message = Buffer.from('Myco documented interoperability text', 'utf8');
const differentMessage = Buffer.from('Myco documented verification control', 'utf8');
for (const type of ['ml-dsa-65', 'slh-dsa-sha2-128s']) {
  const keys = interchange(type);
  const signature = sign(null, message, keys.privateKey);
  assert.equal(verify(null, message, keys.publicKey, signature), true);
  assert.equal(verify(null, message, keys.originalPublicKey, signature), true);
  assert.equal(verify(null, differentMessage, keys.publicKey, signature), false);
  console.log(type, 'signature, key envelope and wrong-message controls PASS');
}
console.log('Provider:', 'Node', process.version, 'OpenSSL', process.versions.openssl);
