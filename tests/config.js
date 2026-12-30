function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env or set it in the environment.`);
  return value;
}

const accounts = {
  standard: required('SAUCEDEMO_STANDARD_USER'),
  problem: required('SAUCEDEMO_PROBLEM_USER'),
  locked: required('SAUCEDEMO_LOCKED_USER'),
  performance: process.env.SAUCEDEMO_PERFORMANCE_USER,
  error: process.env.SAUCEDEMO_ERROR_USER,
  visual: process.env.SAUCEDEMO_VISUAL_USER,
  unknown: 'unknown_user',
};

const password = required('SAUCEDEMO_PASSWORD');

module.exports = { accounts, password };
