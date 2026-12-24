import { test } from '@japa/runner'
import { productionReviewArgs } from '../../app/services/production_update_review.js'

test('production review binds host identity and a fixed private package path', ({ assert }) => {
  const home = '/data/data/com.termux/files/home'
  const input = { platform: 'android', arch: 'arm64', prefix: '/data/data/com.termux/files/usr',
    root: home + '/nomad-m2b', environmentFile: home + '/.nomad_env',
    source: home + '/nomad-src/admin', pid: 42, signer: 'offgrid-prod-release',
    adapter: '/private/build/resources/update/offgrid_production_trust_adapter.py' }
  const args = productionReviewArgs({ ...input, packageReview: true })!
  assert.deepEqual(args.slice(-2), ['--package', home + '/nomad-m2b/update/incoming/production-review.tar.gz'])
  assert.notInclude(productionReviewArgs(input)!, '--package')
  for (const change of [{ platform: 'linux' }, { arch: 'x64' }, { signer: 'offgrid-test-release' },
    { root: home + '/nomad' }, { environmentFile: home + '/other' }, { source: '/tmp/admin' },
    { prefix: '/tmp/usr' }, { pid: 0 }]) {
    assert.isNull(productionReviewArgs({ ...input, ...change }))
  }
})
