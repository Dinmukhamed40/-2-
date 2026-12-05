// Барлық баптаулар ортa айнымалыларынан (Environment Variables) оқылады
const isProd = process.env.NODE_ENV === 'production';

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET ортa айнымалысы міндетті (production режимінде)');
}

module.exports = {
  isProd,
  // dev режимінде ғана әдепкі құпия кілт; production-да ЕШҚАШАН қолданылмайды
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10
};
