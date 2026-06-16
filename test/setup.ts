// Runs before any test module is imported.
//
// Importing the production modules constructs the `copperdb` singleton at module
// load. We point it at an in-memory database and mark the environment as test so
// it does not touch a real file or hit the network. Tests use their own
// CopperDb instances rather than this singleton.
process.env.NODE_ENV = 'test';
process.env.DATABASE_PATH = ':memory:';
