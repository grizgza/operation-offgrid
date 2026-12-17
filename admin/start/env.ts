/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

const env = await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number.optional(),
  APP_KEY: Env.schema.string.optional(),
  HOST: Env.schema.string.optional({ format: 'host' }),
  URL: Env.schema.string.optional(),
  LOG_LEVEL: Env.schema.string.optional(),
  INTERNET_STATUS_TEST_URL: Env.schema.string.optional(),
  DISABLE_COMPRESSION: Env.schema.boolean.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring storage paths
  |----------------------------------------------------------
  */
  NOMAD_HOME: Env.schema.string.optional(),
  NOMAD_ENV_FILE: Env.schema.string.optional(),
  NOMAD_SUPERVISOR_PATH: Env.schema.string.optional(),
  NOMAD_LOG_PATH: Env.schema.string.optional(),
  NOMAD_CONFIG_PATH: Env.schema.string.optional(),
  NOMAD_ALLOW_LAN: Env.schema.boolean.optional(),
  NOMAD_SERVICE_BACKEND: Env.schema.enum.optional(['native', 'docker'] as const),
  NOMAD_SECURE_COOKIE: Env.schema.boolean.optional(),
  NOMAD_STORAGE_PATH: Env.schema.string.optional(),
  NOMAD_SHARED_FILES_PATH: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring session package
  |----------------------------------------------------------
  */
  //SESSION_DRIVER: Env.schema.enum(['cookie', 'memory'] as const),

  /*
  |----------------------------------------------------------
  | Variables for configuring the database package
  |----------------------------------------------------------
  */
  DB_FILENAME: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring the Redis connection
  |----------------------------------------------------------
  */
  REDIS_HOST: Env.schema.string.optional({ format: 'host' }),
  REDIS_PORT: Env.schema.number.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring Project Nomad's external API URL
  |----------------------------------------------------------
  */
  NOMAD_API_URL: Env.schema.string.optional(),
})

export default env
