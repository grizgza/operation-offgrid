import { Head } from '@inertiajs/react'
import MarkdocRenderer from '~/components/MarkdocRenderer'
import DocsLayout from '~/layouts/DocsLayout'

export default function Show({ content }: { content: any; }) {
  return (
    <DocsLayout>
      <Head title={'Documentation'} />
      <main className="min-w-0 w-full px-4 py-6 sm:px-6 lg:px-10 xl:py-8">
        <div className="max-w-4xl">
          <MarkdocRenderer content={content} />
        </div>
      </main>
    </DocsLayout>
  )
}
