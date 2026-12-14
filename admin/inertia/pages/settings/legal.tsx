import { Head } from '@inertiajs/react'
import SettingsLayout from '~/layouts/SettingsLayout'
import BrandLogo from '~/components/BrandLogo'

export default function LegalPage({ appVersion }: { appVersion: string }) {
  return (
    <SettingsLayout>
      <Head title="About & Legal | Operation OFFGRID" />
      <main className="w-full min-w-0 px-5 py-6 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-5xl space-y-10">
          <header className="flex flex-col items-start gap-5 rounded-2xl border border-border-subtle bg-surface-primary p-6 sm:flex-row sm:items-center">
            <BrandLogo linkToHome={false} className="h-auto w-full max-w-xl" />
            <div className="min-w-0">
              <h1 className="text-3xl font-semibold text-text-primary">Operation OFFGRID</h1>
              <p className="mt-1 text-lg text-text-secondary">Digital Basecamp</p>
              <p className="mt-1 text-sm text-text-muted">Always Operational.</p>
              <p className="mt-3 text-sm text-text-secondary">Version {appVersion}</p>
            </div>
          </header>

          <section className="space-y-3">
            <h2 className="text-2xl font-semibold text-text-primary">About</h2>
            <p className="text-text-primary">Operation OFFGRID is a self-hosted, offline-first digital basecamp that brings essential information, tools, communication-ready infrastructure and entertainment together in one locally accessible platform.</p>
            <p className="text-text-secondary">Designed for native Android and Termux operation, it can provide installed knowledge libraries, offline maps, local AI, file sharing, retro gaming, translation, books, documents and notes. Supported features work offline after their required assets and content are installed. Availability depends on configuration, storage permissions and installed services.</p>
            <p className="text-text-secondary">This independent project is derived from <a className="text-brand-primary underline" href="https://github.com/Crosstalk-Solutions/project-nomad" target="_blank" rel="noreferrer">Project N.O.M.A.D.</a>, originally developed by Crosstalk Solutions LLC. Operation OFFGRID is not an official upstream release, and is not affiliated with, sponsored or endorsed by its maintainers. Source repository: <a className="break-all text-brand-primary underline" href="https://github.com/iSignalOnline/nomad-termux" target="_blank" rel="noreferrer">github.com/iSignalOnline/nomad-termux</a>.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-semibold text-text-primary">License and attribution</h2>
            <p className="text-text-primary">The repository retains the original Apache License, Version 2.0 and its copyright notices, including Copyright 2024–2026 Crosstalk Solutions LLC. Read the full <a className="text-brand-primary underline" href="/licenses/apache-2.0.txt" target="_blank" rel="noreferrer">LICENSE</a>. Preserve applicable copyright, attribution and license notices when redistributing; modified files should carry notices of changes where required. The license is provided on an “AS IS” basis.</p>
            <p className="text-text-secondary">Integrated components remain separate works with their own terms and attribution. See the bundled license files and each upstream project for the exact terms applicable to the installed version.</p>
            <ul className="grid gap-2 text-text-secondary sm:grid-cols-2">
              <li><a className="text-brand-primary underline" href="https://www.kiwix.org/">Kiwix</a> — offline content library</li>
              <li><a className="text-brand-primary underline" href="https://github.com/9001/copyparty">Copyparty</a> — file sharing</li>
              <li><a className="text-brand-primary underline" href="https://github.com/EmulatorJS/EmulatorJS">EmulatorJS</a> — browser game runtime</li>
              <li><a className="text-brand-primary underline" href="https://maplibre.org/">MapLibre</a> and <a className="text-brand-primary underline" href="https://github.com/protomaps/PMTiles">PMTiles</a> — mapping</li>
              <li><a className="text-brand-primary underline" href="https://github.com/browsermt/bergamot-translator">Bergamot</a> — local translation</li>
              <li><a className="text-brand-primary underline" href="https://github.com/mozilla/pdf.js">PDF.js</a> and <a className="text-brand-primary underline" href="https://github.com/johnfactotum/foliate-js">Foliate</a> — document readers</li>
              <li><a className="text-brand-primary underline" href="https://github.com/gchq/CyberChef">CyberChef</a> — data tools</li>
              <li><a className="text-brand-primary underline" href="https://mdxeditor.dev/">MDXEditor</a> — note editing</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-semibold text-text-primary">Privacy and network use</h2>
            <p className="text-text-primary">The native app keeps its database, credentials and runtime configuration in Termux private storage. Local inference and translation run on-device when their native runtime, models and language packs are installed. If you configure an external AI provider, prompts are sent to that provider. Download, update, connectivity, benchmark-sharing and subscription features may contact their configured external services when used; review those controls before enabling them.</p>
            <p className="text-text-secondary">The service listens on loopback by default. LAN access is optional. Enabling passwordless LAN access makes the service available to devices on that network without an application password; use it only on a network you trust.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-semibold text-text-primary">Content and medical information</h2>
            <p className="text-text-primary">Libraries, maps, documents and other user-selected content can come from third parties. Operation OFFGRID does not guarantee their accuracy, availability or suitability; inclusion is not endorsement. Medical and emergency references are informational only, may be out of date and are not a substitute for professional advice or emergency services.</p>
          </section>
        </div>
      </main>
    </SettingsLayout>
  )
}
