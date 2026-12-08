import { BaseCommand } from '@adonisjs/core/ace'
import { createAdministrator, readAdministrator } from '#services/local_credentials'

export default class AdminSetup extends BaseCommand {
  static commandName = 'admin:setup'
  static description = 'Create the local administrator using a hidden terminal prompt'

  async run() {
    if (await readAdministrator()) {
      this.logger.error('An administrator is already configured.')
      this.exitCode = 1
      return
    }

    const password = await this.prompt.secure('Administrator password')
    const confirmation = await this.prompt.secure('Confirm administrator password')
    if (password !== confirmation) {
      this.logger.error('Passwords differ.')
      this.exitCode = 1
      return
    }

    await createAdministrator(password)
    this.logger.success('Administrator configured.')
  }
}
