const { generateKeyPair, SignJWT, jwtVerify } = require('jose');

const issuer = 'https://issuer.example';
const audience = 'orders-api';

// The fixture issues its own short-lived tokens. No external identity provider.
async function createIssuer() {
  const { privateKey, publicKey } = await generateKeyPair('ES256');

  function issue(scope) {
    return new SignJWT({ scope })
      .setProtectedHeader({ alg: 'ES256' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }

  function authorize(settings) {
    return async (req, res, next) => {
      const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token) return res.status(401).json({ error: 'Token required' });

      let payload;
      try {
        ({ payload } = await jwtVerify(token, publicKey, {
          issuer, audience, algorithms: ['ES256'], requiredClaims: ['exp', 'scope'],
        }));
      } catch {
        return res.status(401).json({ error: 'Invalid token' });
      }

      const required = req.method === 'GET' ? settings.readScopes : 'orders:write';
      const granted = new Set(payload.scope.split(' '));
      if (!required.split(' ').every(scope => granted.has(scope))) {
        return res.status(403).json({ error: 'Insufficient scope' });
      }

      // The order handler should never receive the bearer header.
      delete req.headers.authorization;
      next();
    };
  }

  return { issue, authorize };
}

module.exports = { createIssuer };
