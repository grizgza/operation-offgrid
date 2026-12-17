import { Head, router, usePage } from '@inertiajs/react'
import { useRef, useState } from 'react'
import StyledTable from '~/components/StyledTable'
import SettingsLayout from '~/layouts/SettingsLayout'
import { NomadOllamaModel } from '../../../types/ollama'
import StyledButton from '~/components/StyledButton'
import useServiceInstalledStatus from '~/hooks/useServiceInstalledStatus'
import Alert from '~/components/Alert'
import { useNotifications } from '~/context/NotificationContext'
import api from '~/lib/api'
import { useModals } from '~/context/ModalContext'
import StyledModal from '~/components/StyledModal'
import type { NomadInstalledModel } from '../../../types/ollama'
import { SERVICE_NAMES } from '../../../constants/service_names'
import Switch from '~/components/inputs/Switch'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import { useMutation, useQuery } from '@tanstack/react-query'
import Input from '~/components/inputs/Input'
import { IconSearch, IconRefresh } from '@tabler/icons-react'
import { formatBytes } from '~/lib/util'
import useDebounce from '~/hooks/useDebounce'
import ActiveModelDownloads from '~/components/ActiveModelDownloads'
import { useSystemInfo } from '~/hooks/useSystemInfo'

export default function ModelsPage(props: {
  models: {
    availableModels: NomadOllamaModel[]
    installedModels: NomadInstalledModel[]
    settings: { chatSuggestionsEnabled: boolean; aiAssistantCustomName: string; remoteOllamaUrl: string; ollamaFlashAttention: boolean; nativeMode: boolean; nativeModel: string; nativeEmbeddingModel: string; nativeContext: number; nativeThreads: number; nativeIdleSeconds: number; nativeMemoryReserveMb: number; nativeModelsPath: string; nativeStatus: any }
    nativeManagement: any
  }
}) {
  const { aiAssistantName } = usePage<{ aiAssistantName: string }>().props
  const { isInstalled } = useServiceInstalledStatus(SERVICE_NAMES.OLLAMA)
  const { addNotification } = useNotifications()
  const { openModal, closeAllModals } = useModals()
  const { debounce } = useDebounce()
  const { data: systemInfo } = useSystemInfo({})

  const [gpuBannerDismissed, setGpuBannerDismissed] = useState(() => {
    try {
      return localStorage.getItem('nomad:gpu-banner-dismissed') === 'true'
    } catch {
      return false
    }
  })
  const [reinstalling, setReinstalling] = useState(false)

  const handleDismissGpuBanner = () => {
    setGpuBannerDismissed(true)
    try {
      localStorage.setItem('nomad:gpu-banner-dismissed', 'true')
    } catch {}
  }

  const handleForceReinstallOllama = () => {
    openModal(
      <StyledModal
        title="Reinstall AI Assistant?"
        onConfirm={async () => {
          closeAllModals()
          setReinstalling(true)
          try {
            const response = await api.forceReinstallService('nomad_ollama')
            if (!response || !response.success) {
              throw new Error(response?.message || 'Force reinstall failed')
            }
            addNotification({
              message: `${aiAssistantName} is being reinstalled with GPU support. This page will reload shortly.`,
              type: 'success',
            })
            try { localStorage.removeItem('nomad:gpu-banner-dismissed') } catch {}
            setTimeout(() => window.location.reload(), 5000)
          } catch (error) {
            addNotification({
              message: `Failed to reinstall: ${error instanceof Error ? error.message : 'Unknown error'}`,
              type: 'error',
            })
            setReinstalling(false)
          }
        }}
        onCancel={closeAllModals}
        open={true}
        confirmText="Reinstall"
        cancelText="Cancel"
      >
        <p className="text-text-primary">
          This will recreate the {aiAssistantName} container with GPU support enabled.
          Your downloaded models will be preserved. The service will be briefly
          unavailable during reinstall.
        </p>
      </StyledModal>,
      'gpu-health-force-reinstall-modal'
    )
  }
  const [chatSuggestionsEnabled, setChatSuggestionsEnabled] = useState(
    props.models.settings.chatSuggestionsEnabled
  )
  const [ollamaFlashAttention, setOllamaFlashAttention] = useState(
    props.models.settings.ollamaFlashAttention
  )
  const [aiAssistantCustomName, setAiAssistantCustomName] = useState(
    props.models.settings.aiAssistantCustomName
  )
  const [remoteOllamaUrl, setRemoteOllamaUrl] = useState(props.models.settings.remoteOllamaUrl)
  const [remoteOllamaError, setRemoteOllamaError] = useState<string | null>(null)
  const [remoteOllamaSaving, setRemoteOllamaSaving] = useState(false)
  const [nativeModel, setNativeModel] = useState(props.models.settings.nativeModel)
  const [nativeEmbeddingModel, setNativeEmbeddingModel] = useState(props.models.settings.nativeEmbeddingModel)
  const [nativeContext, setNativeContext] = useState(props.models.settings.nativeContext)
  const [nativeThreads, setNativeThreads] = useState(props.models.settings.nativeThreads)
  const runtimeLifecycle = props.models.settings.nativeStatus?.lifecycle
  const seconds = (value?: number | null) => typeof value === 'number' ? `${(value / 1000).toFixed(1)} s` : '—'
  const [nativeIdleSeconds, setNativeIdleSeconds] = useState(props.models.settings.nativeIdleSeconds)
  const [nativeMemoryReserveMb, setNativeMemoryReserveMb] = useState(props.models.settings.nativeMemoryReserveMb)
  const [importingModel, setImportingModel] = useState(false)
  const [verifyingModel, setVerifyingModel] = useState<string | null>(null)
  const nativeManagement = useQuery({
    queryKey: ['native-model-management'],
    queryFn: async () => await api.getNativeModelManagement(),
    enabled: props.models.settings.nativeMode,
    initialData: props.models.nativeManagement,
    refetchInterval: props.models.settings.nativeMode ? 1500 : false,
  })
  const managedModels = nativeManagement.data?.installed || props.models.installedModels

  async function handleImportNativeModel(file?: File) {
    if (!file) return
    setImportingModel(true)
    try {
      const result = await api.importNativeModel(file)
      addNotification({ message: `Imported and verified ${result.model.name}.`, type: 'success' })
      await nativeManagement.refetch()
    } catch (error: any) {
      addNotification({ message: error?.response?.data?.error || error?.message || 'GGUF import failed.', type: 'error' })
    } finally { setImportingModel(false) }
  }

  async function handleVerifyNativeModel(model: string) {
    setVerifyingModel(model)
    try {
      const result = await api.verifyNativeModel(model)
      addNotification({ message: `${result.name} passed GGUF and SHA-256 verification.`, type: 'success' })
      await nativeManagement.refetch()
    } catch (error: any) {
      addNotification({ message: error?.response?.data?.error || error?.message || 'Model verification failed.', type: 'error' })
    } finally { setVerifyingModel(null) }
  }

  async function handleSaveRemoteOllama() {
    setRemoteOllamaError(null)
    setRemoteOllamaSaving(true)
    try {
      const res = await api.configureRemoteOllama(remoteOllamaUrl || null)
      if (res?.success) {
        addNotification({ message: res.message, type: 'success' })
        router.reload()
      }
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || 'Failed to configure remote Ollama.'
      setRemoteOllamaError(msg)
    } finally {
      setRemoteOllamaSaving(false)
    }
  }

  async function handleClearRemoteOllama() {
    setRemoteOllamaError(null)
    setRemoteOllamaSaving(true)
    try {
      const res = await api.configureRemoteOllama(null)
      if (res?.success) {
        setRemoteOllamaUrl('')
        addNotification({ message: 'Remote Ollama configuration cleared.', type: 'success' })
        router.reload()
      }
    } catch (error: any) {
      setRemoteOllamaError(error?.message || 'Failed to clear remote Ollama.')
    } finally {
      setRemoteOllamaSaving(false)
    }
  }

  const [query, setQuery] = useState('')
  const [queryUI, setQueryUI] = useState('')
  const [limit, setLimit] = useState(15)

  const debouncedSetQuery = debounce((val: string) => {
    setQuery(val)
  }, 300)

  const forceRefreshRef = useRef(false)
  const [isForceRefreshing, setIsForceRefreshing] = useState(false)

  const { data: availableModelData, isFetching, refetch } = useQuery({
    queryKey: ['ollama', 'availableModels', query, limit],
    enabled: !props.models.settings.nativeMode,
    queryFn: async () => {
      const force = forceRefreshRef.current
      forceRefreshRef.current = false
      const res = await api.getAvailableModels({
        query,
        recommendedOnly: false,
        limit,
        force: force || undefined,
      })
      if (!res) {
        return {
          models: [],
          hasMore: false,
        }
      }
      return res
    },
    initialData: { models: props.models.availableModels, hasMore: false },
  })

  async function handleForceRefresh() {
    forceRefreshRef.current = true
    setIsForceRefreshing(true)
    await refetch()
    setIsForceRefreshing(false)
    addNotification({ message: 'Model list refreshed from remote.', type: 'success' })
  }

  async function handleInstallModel(modelName: string) {
    try {
      const res = await api.downloadModel(modelName)
      if (res.success) {
        addNotification({
          message: `Model download initiated for ${modelName}. It may take some time to complete.`,
          type: 'success',
        })
        if (props.models.settings.nativeMode) await nativeManagement.refetch()
      }
    } catch (error) {
      console.error('Error installing model:', error)
      addNotification({
        message: `There was an error installing the model: ${modelName}. Please try again.`,
        type: 'error',
      })
    }
  }

  async function handleDeleteModel(modelName: string) {
    try {
      const res = await api.deleteModel(modelName)
      if (res.success) {
        addNotification({
          message: `Model deleted: ${modelName}.`,
          type: 'success',
        })
      }
      closeAllModals()
      router.reload()
    } catch (error) {
      console.error('Error deleting model:', error)
      addNotification({
        message: `There was an error deleting the model: ${modelName}. Please try again.`,
        type: 'error',
      })
    }
  }

  async function confirmDeleteModel(model: string) {
    openModal(
      <StyledModal
        title="Delete Model?"
        onConfirm={() => {
          handleDeleteModel(model)
        }}
        onCancel={closeAllModals}
        open={true}
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="primary"
      >
        <p className="text-text-primary">
          Are you sure you want to delete this model? You will need to download it again if you want
          to use it in the future.
        </p>
      </StyledModal>,
      'confirm-delete-model-modal'
    )
  }

  const updateSettingMutation = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: boolean | string | number }) => {
      return await api.updateSetting(key, value)
    },
    onSuccess: () => {
      addNotification({
        message: 'Setting updated successfully.',
        type: 'success',
      })
    },
    onError: (error) => {
      console.error('Error updating setting:', error)
      addNotification({
        message: 'There was an error updating the setting. Please try again.',
        type: 'error',
      })
    },
  })

  return (
    <SettingsLayout>
      <Head title={`${aiAssistantName} Settings | Operation OFFGRID`} />
      <div className="w-full">
        <main className="px-12 py-6">
          <h1 className="text-4xl font-semibold mb-4">{aiAssistantName}</h1>
          <p className="text-text-muted mb-4">
            Easily manage the {aiAssistantName}'s settings and installed models. We recommend
            starting with smaller models first to see how they perform on your system before moving
            on to larger ones.
          </p>
          {!isInstalled && (
            <Alert
              title={`${aiAssistantName}'s dependencies are not installed. Please install them to manage AI models.`}
              type="warning"
              variant="solid"
              className="!mt-6"
            />
          )}
          {isInstalled && systemInfo?.gpuHealth?.status === 'passthrough_failed' && !gpuBannerDismissed && (
            <Alert
              type="warning"
              variant="bordered"
              title="GPU Not Accessible"
              message={`Your system has an NVIDIA GPU, but ${aiAssistantName} can't access it. AI is running on CPU only, which is significantly slower.`}
              className="!mt-6"
              dismissible={true}
              onDismiss={handleDismissGpuBanner}
              buttonProps={{
                children: `Fix: Reinstall ${aiAssistantName}`,
                icon: 'IconRefresh',
                variant: 'action',
                size: 'sm',
                onClick: handleForceReinstallOllama,
                loading: reinstalling,
                disabled: reinstalling,
              }}
            />
          )}

          <StyledSectionHeader title="Settings" className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <div className="space-y-4">
              <Switch
                checked={chatSuggestionsEnabled}
                onChange={(newVal) => {
                  setChatSuggestionsEnabled(newVal)
                  updateSettingMutation.mutate({ key: 'chat.suggestionsEnabled', value: newVal })
                }}
                label="Chat Suggestions"
                description="Display AI-generated conversation starters in the chat interface"
              />
              <Switch
                checked={ollamaFlashAttention}
                onChange={(newVal) => {
                  setOllamaFlashAttention(newVal)
                  updateSettingMutation.mutate({ key: 'ai.ollamaFlashAttention', value: newVal })
                }}
                label="Flash Attention"
                description="Enables OLLAMA_FLASH_ATTENTION=1 for improved memory efficiency. Disable if you experience instability. Takes effect after reinstalling the AI Assistant."
              />
              <Input
                name="aiAssistantCustomName"
                label="Assistant Name"
                helpText='Give your AI assistant a custom name that will be used in the chat interface and other areas of the application.'
                placeholder="AI Assistant"
                value={aiAssistantCustomName}
                onChange={(e) => setAiAssistantCustomName(e.target.value)}
                onBlur={() =>
                  updateSettingMutation.mutate({
                    key: 'ai.assistantCustomName',
                    value: aiAssistantCustomName,
                  })
                }
              />
            </div>
          </div>

          {props.models.settings.nativeMode && (
            <>
              <StyledSectionHeader title="Native llama.cpp Runtime" className="mt-8 mb-4" />
              <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6 space-y-4">
                <p className="text-sm text-text-secondary">
                  CPU inference runs locally through the existing AI API. Manage GGUF files here or import a compatible local model. The validated default profile uses one model, 512 context tokens and one thread.
                </p>
                <p className="text-sm text-text-muted">
                  Runtime: {props.models.settings.nativeStatus?.available ? props.models.settings.nativeStatus.version || 'available' : 'llama-server not found'} · Listener: {props.models.settings.nativeStatus?.host || '127.0.0.1'}:{props.models.settings.nativeStatus?.port || 11434} · State: {props.models.settings.nativeStatus?.running ? props.models.settings.nativeStatus.healthy ? 'healthy' : 'starting/unhealthy' : 'unloaded'}
                </p>
                <details className="rounded-control border border-border-subtle bg-surface-secondary px-3 py-2 text-sm text-text-secondary">
                  <summary className="cursor-pointer font-medium text-text-primary">Inference diagnostics</summary>
                  <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                    <div><dt className="text-text-muted">Lifecycle / PID</dt><dd>{runtimeLifecycle?.phase ?? '—'} / {runtimeLifecycle?.pid ?? '—'}</dd></div>
                    <div><dt className="text-text-muted">Process uptime</dt><dd>{seconds(runtimeLifecycle?.processUptimeMs)}</dd></div>
                    <div><dt className="text-text-muted">Request queue wait</dt><dd>{seconds(runtimeLifecycle?.lastRequestQueueWaitMs)}</dd></div>
                    <div><dt className="text-text-muted">Last response duration</dt><dd>{seconds(runtimeLifecycle?.lastRequestDurationMs)}</dd></div>
                    <div><dt className="text-text-muted">First generated content</dt><dd>{seconds(runtimeLifecycle?.lastFirstTokenMs)}</dd></div>
                    <div><dt className="text-text-muted">Prompt evaluation</dt><dd>{runtimeLifecycle?.lastPromptTokens ?? '—'} tokens · {runtimeLifecycle?.lastPromptEvalTokensPerSecond ?? '—'} tokens/s</dd></div>
                    <div><dt className="text-text-muted">Generation</dt><dd>{runtimeLifecycle?.lastGeneratedTokens ?? '—'} tokens · {runtimeLifecycle?.lastGenerationTokensPerSecond ?? '—'} tokens/s</dd></div>
                    <div><dt className="text-text-muted">Idle unload in</dt><dd>{seconds(runtimeLifecycle?.idleUnloadInMs)}</dd></div>
                  </dl>
                </details>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block text-sm text-text-primary">Default chat model
                    <select className="mt-1 w-full rounded-md border border-border-subtle bg-surface-primary px-3 py-2" value={nativeModel} onChange={(e) => { setNativeModel(e.target.value); updateSettingMutation.mutate({ key: 'ai.nativeModel', value: e.target.value }) }}>
                      {!managedModels.some((model: any) => model.name === nativeModel) && <option value={nativeModel}>{nativeModel} (not installed)</option>}
                      {managedModels.filter((model: any) => model.details?.task !== 'embedding').map((model: any) => <option key={model.name} value={model.name}>{model.name}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm text-text-primary">Default embedding model
                    <select className="mt-1 w-full rounded-md border border-border-subtle bg-surface-primary px-3 py-2" value={nativeEmbeddingModel} onChange={(e) => { setNativeEmbeddingModel(e.target.value); updateSettingMutation.mutate({ key: 'ai.nativeEmbeddingModel', value: e.target.value }) }}>
                      {!managedModels.some((model: any) => model.name === nativeEmbeddingModel) && <option value={nativeEmbeddingModel}>{nativeEmbeddingModel} (not installed)</option>}
                      {managedModels.filter((model: any) => model.details?.task === 'embedding').map((model: any) => <option key={model.name} value={model.name}>{model.name}</option>)}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input name="nativeContext" type="number" min={128} max={32768} label="Context tokens" value={nativeContext} onChange={(e) => setNativeContext(Number(e.target.value))} onBlur={() => updateSettingMutation.mutate({ key: 'ai.nativeContext', value: nativeContext })} />
                  <Input name="nativeThreads" type="number" min={1} max={64} label="CPU threads" value={nativeThreads} onChange={(e) => setNativeThreads(Number(e.target.value))} onBlur={() => updateSettingMutation.mutate({ key: 'ai.nativeThreads', value: nativeThreads })} />
                  <Input name="nativeIdleSeconds" type="number" min={0} max={86400} label="Idle unload seconds (0 unloads after each request)" value={nativeIdleSeconds} onChange={(e) => setNativeIdleSeconds(Number(e.target.value))} onBlur={() => updateSettingMutation.mutate({ key: 'ai.nativeIdleSeconds', value: nativeIdleSeconds })} />
                  <Input name="nativeMemoryReserveMb" type="number" min={128} max={65536} label="Free memory reserve (MiB)" value={nativeMemoryReserveMb} onChange={(e) => setNativeMemoryReserveMb(Number(e.target.value))} onBlur={() => updateSettingMutation.mutate({ key: 'ai.nativeMemoryReserveMb', value: nativeMemoryReserveMb })} />
                </div>
                <p className="text-sm text-text-muted">Storage available: {formatBytes(nativeManagement.data?.availableStorageBytes || 0)} · Memory available: {formatBytes(nativeManagement.data?.availableMemoryBytes || 0)}. Model memory is an estimate and varies with context and runtime.</p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className={`inline-flex cursor-pointer items-center rounded-md bg-brand-primary px-4 py-2 text-sm font-semibold text-on-primary ${importingModel ? 'opacity-50' : ''}`}>
                    {importingModel ? 'Importing…' : 'Import local GGUF'}
                    <input className="sr-only" type="file" accept=".gguf,application/octet-stream" disabled={importingModel} onChange={(event) => { void handleImportNativeModel(event.target.files?.[0]); event.currentTarget.value = '' }} />
                  </label>
                  <span className="text-xs text-text-muted">Up to 4 GiB. The upload is staged and verified before installation.</span>
                </div>
                <div className="mt-6 space-y-3">
                  <h3 className="font-semibold text-text-primary">Recommended GGUF models</h3>
                  {nativeManagement.data?.catalog?.map((model: any) => (
                    <div key={model.id} className="rounded-lg border border-border-subtle p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-text-primary">{model.name}</p>
                          <p className="text-sm text-text-secondary">{model.description}</p>
                          <p className="mt-2 text-xs text-text-muted">{model.sizeLabel} · estimated memory {formatBytes(model.estimatedMemoryBytes)} · {model.hardware}</p>
                          {(model.estimatedMemoryBytes > (nativeManagement.data?.availableMemoryBytes || 0) || model.sizeBytes > (nativeManagement.data?.availableStorageBytes || 0)) && <p className="mt-1 text-xs font-medium text-amber-700">This model may exceed currently available memory or storage. Estimates are approximate; check device capacity before downloading or loading.</p>}
                          <p className="mt-1 text-xs text-text-muted">License: <a className="underline" href={model.licenseUrl} target="_blank" rel="noreferrer">{model.license}</a> · pinned revision <code className="break-all">{model.revision}</code></p>
                          {model.partialBytes > 0 && <p className="mt-1 text-xs text-amber-700">Recoverable partial download: {formatBytes(model.partialBytes)}. The next attempt resumes when the source supports ranges.</p>}
                        </div>
                        {model.installed ? <span className="rounded bg-green-100 px-3 py-1 text-sm text-green-800">Installed</span> : <StyledButton variant="primary" size="sm" disabled={Boolean(nativeManagement.data?.jobs?.some((job: any) => job.status === 'downloading'))} onClick={() => void handleInstallModel(model.id)}>Download</StyledButton>}
                      </div>
                      {model.download?.status === 'downloading' && <div className="mt-3">
                        <div className="flex justify-between text-xs text-text-muted"><span>{formatBytes(model.download.downloadedBytes)} / {model.download.totalBytes ? formatBytes(model.download.totalBytes) : model.sizeLabel}</span><span>{Math.floor(model.download.percent)}%</span></div>
                        <div className="mt-1 h-2 overflow-hidden rounded bg-surface-secondary"><div className="h-full bg-desert-green" style={{ width: `${model.download.percent}%` }} /></div>
                        <button className="mt-2 text-sm text-red-600 underline" onClick={async () => { await api.cancelNativeModelDownload(model.download.id); await nativeManagement.refetch() }}>Cancel download</button>
                      </div>}
                      {model.download?.status === 'failed' && <p className="mt-2 text-sm text-red-600">{model.download.error}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <StyledSectionHeader title="Installed Models" className="mt-12 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            {managedModels.length === 0 ? (
              <p className="text-text-muted">
                No models installed. Browse the model catalog below to get started.
              </p>
            ) : (
              <div className="min-w-0 overflow-x-auto">
                <table className="min-w-full divide-y divide-border-subtle">
                  <thead>
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                        Model
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                        Parameters
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                        Disk Size
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-text-muted uppercase tracking-wider">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {managedModels.map((model: any) => (
                      <tr key={model.name} className="hover:bg-surface-secondary">
                        <td className="px-4 py-3">
                          <span className="text-sm font-medium text-text-primary">{model.name}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm text-text-secondary">
                            {model.details?.parameter_size || 'N/A'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm text-text-secondary">
                            {formatBytes(model.size)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {props.models.settings.nativeMode && <div className="flex justify-end gap-2">
                            <StyledButton variant="secondary" size="sm" loading={verifyingModel === model.name} onClick={() => void handleVerifyNativeModel(model.name)}>Verify</StyledButton>
                            <StyledButton variant="danger" size="sm" onClick={() => confirmDeleteModel(model.name)}>Delete</StyledButton>
                          </div>}
                          {!props.models.settings.nativeMode && <StyledButton
                            variant="danger"
                            size="sm"
                            onClick={() => confirmDeleteModel(model.name)}
                            icon="IconTrash"
                          >
                            Delete
                          </StyledButton>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!props.models.settings.nativeMode && <>
          <StyledSectionHeader title="Remote Connection" className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <p className="text-sm text-text-secondary mb-4">
              Connect to any OpenAI-compatible API server — Ollama, LM Studio, llama.cpp, and others are all supported.
              For remote Ollama instances, the host must be started with <code className="bg-surface-secondary px-1 rounded">OLLAMA_HOST=0.0.0.0</code>.
            </p>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Input
                  name="remoteOllamaUrl"
                  label="Remote Ollama/OpenAI API URL"
                  placeholder="http://192.168.1.100:11434  (or :1234 for OpenAI API Compatible Apps)"
                  value={remoteOllamaUrl}
                  onChange={(e) => {
                    setRemoteOllamaUrl(e.target.value)
                    setRemoteOllamaError(null)
                  }}
                />
                {remoteOllamaError && (
                  <p className="text-sm text-red-600 mt-1">{remoteOllamaError}</p>
                )}
              </div>
              <StyledButton
                variant="primary"
                onClick={handleSaveRemoteOllama}
                loading={remoteOllamaSaving}
                disabled={remoteOllamaSaving || !remoteOllamaUrl}
                className="mb-0.5"
              >
                Save &amp; Test
              </StyledButton>
              {props.models.settings.remoteOllamaUrl && (
                <StyledButton
                  variant="danger"
                  onClick={handleClearRemoteOllama}
                  loading={remoteOllamaSaving}
                  disabled={remoteOllamaSaving}
                  className="mb-0.5"
                >
                  Clear
                </StyledButton>
              )}
            </div>
          </div>

          <ActiveModelDownloads withHeader />

          <StyledSectionHeader title="Models" className="mt-12 mb-4" />
          <Alert
            type="info"
            variant="bordered"
            title="Model downloading is only supported when using a Ollama backend."
            message="If you are connected to an OpenAI API host (e.g. LM Studio), please download models directly in that application."
            className="mb-4"
          />
          <div className="flex justify-start items-center gap-3 mt-4">
            <Input
              name="search"
              label=""
              placeholder="Search language models.."
              value={queryUI}
              onChange={(e) => {
                setQueryUI(e.target.value)
                debouncedSetQuery(e.target.value)
              }}
              className="w-1/3"
              leftIcon={<IconSearch className="w-5 h-5 text-text-muted" />}
            />
            <StyledButton
              variant="secondary"
              onClick={handleForceRefresh}
              icon="IconRefresh"
              loading={isForceRefreshing}
              className='mt-1'
            >
              Refresh Models
            </StyledButton>
          </div>
          <StyledTable<NomadOllamaModel>
            className="font-semibold mt-4"
            rowLines={true}
            columns={[
              {
                accessor: 'name',
                title: 'Name',
                render(record) {
                  return (
                    <div className="flex flex-col">
                      <p className="text-lg font-semibold">{record.name}</p>
                      <p className="text-sm text-text-muted">{record.description}</p>
                    </div>
                  )
                },
              },
              {
                accessor: 'estimated_pulls',
                title: 'Estimated Pulls',
              },
              {
                accessor: 'model_last_updated',
                title: 'Last Updated',
              },
            ]}
            data={availableModelData?.models || []}
            loading={isFetching}
            expandable={{
              expandedRowRender: (record) => (
                <div className="pl-14">
                  <div className="bg-surface-primary overflow-hidden">
                    <table className="min-w-full divide-y divide-border-subtle">
                      <thead className="bg-surface-primary">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                            Tag
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                            Input Type
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                            Context Size
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                            Model Size
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-surface-primary divide-y divide-border-subtle">
                        {record.tags.map((tag, tagIndex) => {
                          const isInstalled = props.models.installedModels.some(
                            (mod) => mod.name === tag.name
                          )
                          return (
                            <tr key={tagIndex} className="hover:bg-surface-secondary">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="text-sm font-medium text-text-primary">
                                  {tag.name}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="text-sm text-text-secondary">{tag.input || 'N/A'}</span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="text-sm text-text-secondary">
                                  {tag.context || 'N/A'}
                                </span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <span className="text-sm text-text-secondary">{tag.size || 'N/A'}</span>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <StyledButton
                                  variant={isInstalled ? 'danger' : 'primary'}
                                  onClick={() => {
                                    if (!isInstalled) {
                                      handleInstallModel(tag.name)
                                    } else {
                                      confirmDeleteModel(tag.name)
                                    }
                                  }}
                                  icon={isInstalled ? 'IconTrash' : 'IconDownload'}
                                >
                                  {isInstalled ? 'Delete' : 'Install'}
                                </StyledButton>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ),
            }}
          />
          <div className="flex justify-center mt-6">
            {availableModelData?.hasMore && (
              <StyledButton
                variant="primary"
                onClick={() => {
                  setLimit((prev) => prev + 15)
                }}
              >
                Load More
              </StyledButton>
            )}
          </div>
          </>}
        </main>
      </div>
    </SettingsLayout>
  )
}
