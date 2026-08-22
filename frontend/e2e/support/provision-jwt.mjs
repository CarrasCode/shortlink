import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const encode = (key, type) => key.export({ type, format: 'der' }).toString('base64');

process.stdout.write(`export IDENTITY_JWT_PRIVATE_KEY='${encode(privateKey, 'pkcs8')}'\n`);
process.stdout.write(`export IDENTITY_JWT_PUBLIC_KEY='${encode(publicKey, 'spki')}'\n`);
process.stdout.write("export IDENTITY_JWT_SECURE_COOKIES='false'\n");
process.stdout.write("export IDENTITY_EMAIL_MODE='log'\n");
