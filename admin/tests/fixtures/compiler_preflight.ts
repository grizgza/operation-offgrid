import 'reflect-metadata'
import { strict as assert } from 'node:assert'
import { inject } from '@adonisjs/core'
import ts from 'typescript'
import { create } from 'ts-node-maintained'

class Dependency {}

@inject()
class Consumer {
  constructor(readonly dependency: Dependency) {}
}

const { config, options } = create()
assert.equal(options.swc, false, 'The Ace loader must use TypeScript')
assert.equal(config.options.experimentalDecorators, true, 'Legacy decorators must be enabled')
assert.equal(config.options.emitDecoratorMetadata, true, 'Decorator metadata must be enabled')
assert.deepEqual(Reflect.getMetadata('design:paramtypes', Consumer), [Dependency])
console.log(`Compiler ready: TypeScript ${ts.version}, AdonisJS constructor metadata verified`)
