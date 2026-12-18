import { Head, router, usePage } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, useMemo, useRef } from 'react'
import AppLayout from '~/layouts/AppLayout'
import StyledButton from '~/components/StyledButton'
import api from '~/lib/api'
import { ServiceSlim } from '../../../types/services'
import CuratedCollectionCard from '~/components/CuratedCollectionCard'
import CategoryCard from '~/components/CategoryCard'
import TierSelectionModal from '~/components/TierSelectionModal'
import WikipediaSelector from '~/components/WikipediaSelector'
import LoadingSpinner from '~/components/LoadingSpinner'
import Alert from '~/components/Alert'
import { IconCheck, IconBooks, IconDeviceGamepad2, IconMap, IconFolder, IconLanguage, IconSchool, IconChefHat, IconRobot, IconNotes, IconBook2, IconInfoCircle, IconCpu } from '@tabler/icons-react'
import { useNotifications } from '~/context/NotificationContext'
import useInternetStatus from '~/hooks/useInternetStatus'
import classNames from 'classnames'
import type { CategoryWithStatus, SpecTier } from '../../../types/collections'
import { resolveTierResources } from '~/lib/collections'
import { SERVICE_NAMES } from '../../../constants/service_names'
import { EASY_SETUP_PROFILES, easySetupAvailability, parseCatalogSize, sumKnownSizes, type EasySetupProfileId } from '~/lib/easySetup'

// Capability definitions - maps user-friendly categories to services
interface Capability {
  id: string
  name: string
  technicalName: string
  description: string
  features: string[]
  services: string[] // service_name values that this capability installs
  icon: string
  builtIn?: boolean
  setupPath?: string
  storageCategories?: Array<'books' | 'documents' | 'roms' | 'translation_models'>
}

const BUILT_IN_CAPABILITIES: Capability[] = [
  { id: 'maps', name: 'Offline Maps', technicalName: 'OFFGRID Maps', description: 'Browse installed maps and add only the regions you need.', features: ['Offline map workspace', 'Choose regional collections below'], services: ['easy-setup-maps'], icon: 'IconMap', builtIn: true },
  { id: 'filemanager', name: 'Native File Manager', technicalName: 'OFFGRID File Manager', description: 'Browse and manage files within authorized storage folders.', features: ['Uses existing File Manager access controls'], services: ['easy-setup-file-manager'], icon: 'IconFolder', builtIn: true },
  { id: 'books', name: 'Books and Documents', technicalName: 'PDF.js · Foliate', description: 'Read PDF and EPUB files from configured storage folders.', features: ['No archive is downloaded by Easy Setup'], services: [SERVICE_NAMES.DOCUMENTS], icon: 'IconBook2', builtIn: true, storageCategories: ['books', 'documents'] },
  { id: 'notes', name: 'Notes', technicalName: 'OFFGRID Notes', description: 'Write and search private local notes.', features: ['Uses the configured Notes storage assignment'], services: [SERVICE_NAMES.FLATNOTES], icon: 'IconNotes', builtIn: true },
]

const OPTIONAL_CAPABILITIES: Capability[] = [
  {
    id: 'information', name: 'Information Library', technicalName: 'Kiwix',
    description: 'Browse offline reference archives. Choose individual archives from the catalog.',
    features: ['Wikipedia and reference collections', 'Downloads are optional and listed separately'],
    services: [SERVICE_NAMES.KIWIX], icon: 'IconBooks', setupPath: '/settings/kiwix',
  },
  { id: 'education', name: 'Education Platform', technicalName: 'Kolibri', description: 'Run the educational platform and choose learning resources separately.', features: ['Learner accounts and progress remain in Kolibri'], services: [SERVICE_NAMES.KOLIBRI], icon: 'IconSchool', setupPath: '/settings/education' },
  { id: 'ai', name: 'AI Assistant', technicalName: 'Native inference', description: 'Use local models after a compatible inference engine and model are available.', features: ['Model files are separate, optional downloads'], services: [SERVICE_NAMES.OLLAMA], icon: 'IconRobot', setupPath: '/settings/models' },
  {
    id: 'datatools', name: 'Data Tools', technicalName: 'CyberChef', description: 'Use local tools for encoding, conversion, hashing and analysis.',
    features: ['The verified application archive is provisioned through Settings'], services: [SERVICE_NAMES.CYBERCHEF], icon: 'IconChefHat', setupPath: '/settings/cyberchef',
  },
  { id: 'retro', name: 'Retro Gaming', technicalName: 'EmulatorJS', description: 'Play games from your own authorized ROM folders.', features: ['No ROMs or copyrighted games are included or downloaded'], services: [SERVICE_NAMES.EMULATORJS], icon: 'IconDeviceGamepad2', setupPath: '/settings/emulatorjs', storageCategories: ['roms'] },
  { id: 'translation', name: 'Offline Translation', technicalName: 'Bergamot', description: 'Install the engine and choose translation packs in Settings.', features: ['Packs can use the configured translation storage'], services: ['easy-setup-translation'], icon: 'IconLanguage', setupPath: '/settings/translation', storageCategories: ['translation_models'] },
]

const ALL_CAPABILITIES = [...BUILT_IN_CAPABILITIES, ...OPTIONAL_CAPABILITIES]

function formatEasyBytes(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  if (value <= 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let amount = value
  let unit = 0
  while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit++ }
  return `${amount.toFixed(unit > 1 ? 1 : 0)} ${units[unit]}`
}

type WizardStep = 1 | 2 | 3 | 4

const CURATED_MAP_COLLECTIONS_KEY = 'curated-map-collections'
const CURATED_CATEGORIES_KEY = 'curated-categories'
const WIKIPEDIA_STATE_KEY = 'wikipedia-state'

export default function EasySetupWizard(props: {
  system: {
    services: ServiceSlim[]
    remoteOllamaUrl: string
    native: boolean
    storage: {
      volumes: Array<{ id: string; label: string; kind: string; totalBytes: number | null; usedBytes: number | null; availableBytes: number | null; state: string; readOnly: boolean }>
      assignments: Record<string, string[]>
      directories: Array<{ category: string; locationId: string; physicalVolumeId?: string; label: string; state: string; readOnly: boolean; availableBytes: number | null }>
    }
    documents: { total: number; available: number }
    translation: { engine: { installed: boolean; available: boolean; sizeBytes: number }; directionCount: number; installedDirections: number }
    education: { supported: boolean; installed: boolean; running: boolean; error: string | null }
  }
}) {
  const { aiAssistantName } = usePage<{ aiAssistantName: string }>().props

  const [currentStep, setCurrentStep] = useState<WizardStep>(1)
  const initialCoreServices = EASY_SETUP_PROFILES[0].capabilities.flatMap((id) => ALL_CAPABILITIES.find((item) => item.id === id)?.services ?? [])
  const [selectedProfile, setSelectedProfile] = useState<EasySetupProfileId>('core')
  const [selectedServices, setSelectedServices] = useState<string[]>(initialCoreServices)
  const [selectedMapCollections, setSelectedMapCollections] = useState<string[]>([])
  const [selectedAiModels, setSelectedAiModels] = useState<string[]>([])
  const [isProcessing, setIsProcessing] = useState(false)
  const [remoteOllamaEnabled, setRemoteOllamaEnabled] = useState(
    () => !!props.system.remoteOllamaUrl
  )
  const [remoteOllamaUrl, setRemoteOllamaUrl] = useState(() => props.system.remoteOllamaUrl ?? '')
  const [remoteOllamaUrlError, setRemoteOllamaUrlError] = useState<string | null>(null)
  const [operationError, setOperationError] = useState<string | null>(null)
  const [operationStatus, setOperationStatus] = useState<string | null>(null)
  const [cancelRemaining, setCancelRemaining] = useState(false)
  const cancelRemainingRef = useRef(false)
  const [draftAssignments, setDraftAssignments] = useState<Record<string, string[]>>(() => ({
    ...props.system.storage.assignments,
  }))

  // Category/tier selection state
  const [selectedTiers, setSelectedTiers] = useState<Map<string, SpecTier>>(new Map())
  const [tierModalOpen, setTierModalOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState<CategoryWithStatus | null>(null)

  // Wikipedia selection state
  const [selectedWikipedia, setSelectedWikipedia] = useState<string | null>(null)

  const { addNotification } = useNotifications()
  const { isOnline } = useInternetStatus()
  const queryClient = useQueryClient()

  const anySelectionMade =
    selectedServices.length > 0 ||
    selectedMapCollections.length > 0 ||
    selectedTiers.size > 0 ||
    selectedAiModels.length > 0 ||
    (selectedWikipedia !== null && selectedWikipedia !== 'none')

  const { data: mapCollections, isLoading: isLoadingMaps, isError: mapCatalogError } = useQuery({
    queryKey: [CURATED_MAP_COLLECTIONS_KEY],
    queryFn: () => api.listCuratedMapCollections(),
    refetchOnWindowFocus: false,
  })

  // Fetch curated categories with tiers
  const { data: categories, isLoading: isLoadingCategories, isError: zimCatalogError } = useQuery({
    queryKey: [CURATED_CATEGORIES_KEY],
    queryFn: () => api.listCuratedCategories(),
    refetchOnWindowFocus: false,
  })

  const { data: recommendedModels, isLoading: isLoadingRecommendedModels, isError: modelCatalogError } = useQuery({
    queryKey: ['recommended-ollama-models'],
    queryFn: async () => {
      const res = await api.getAvailableModels({ recommendedOnly: true })
      if (!res) {
        return []
      }
      return res.models
    },
    refetchOnWindowFocus: false,
  })

  // Fetch Wikipedia options and current state
  const { data: wikipediaState, isLoading: isLoadingWikipedia, isError: wikipediaCatalogError } = useQuery({
    queryKey: [WIKIPEDIA_STATE_KEY],
    queryFn: () => api.getWikipediaState(),
    refetchOnWindowFocus: false,
  })

  // All services for display purposes
  // Services that are already installed
  const installedServices = props.system.services.filter((service) => service.installed)

  const capabilityAvailability = (capability: Capability) => {
    if (capability.builtIn) return easySetupAvailability({ installed: true, supported: true })
    if (capability.id === 'translation') return easySetupAvailability({ installed: props.system.translation.engine.installed, supported: props.system.native, available: props.system.translation.engine.available })
    if (capability.id === 'education') return easySetupAvailability({ installed: props.system.education.installed, supported: props.system.education.supported })
    const service = props.system.services.find((item) => capability.services.includes(item.service_name))
    if (service?.installed) return 'ready' as const
    if (capability.id === 'ai' && props.system.native) return 'available' as const
    if ((capability.id === 'datatools' || capability.id === 'retro') && props.system.native) return 'available' as const
    if ((capability.id === 'datatools' || capability.id === 'retro') && !props.system.native) return 'unsupported' as const
    if (service?.status === 'unsupported') return 'unsupported' as const
    if (!service && !capability.services.some((name) => name.startsWith('easy-setup-'))) return 'unavailable' as const
    if (capability.id === 'ai' && !service?.installed) return 'unavailable' as const
    return easySetupAvailability({ installed: false, supported: true })
  }

  const capabilityStatusLabel = (capability: Capability) => {
    const state = capabilityAvailability(capability)
    if (state === 'ready') {
      const service = props.system.services.find((item) => capability.services.includes(item.service_name))
      if (service?.status === 'stopped' || (capability.id === 'education' && !props.system.education.running)) return 'Installed · stopped'
      if (service?.status === 'running' || (capability.id === 'education' && props.system.education.running)) return 'Installed · running'
      return 'Installed'
    }
    if (state === 'available') return 'Available in Settings'
    if (state === 'unavailable') return 'Unavailable right now'
    return 'Unsupported on this installation'
  }

  const selectedCapabilities = ALL_CAPABILITIES.filter((capability) => capability.services.every((service) => selectedServices.includes(service)))

  const selectedContentBytes = useMemo(() => {
    const sizes: Array<number | null> = []
    for (const slug of selectedMapCollections) {
      const collection = mapCollections?.find((item) => item.slug === slug)
      sizes.push(collection ? sumKnownSizes(collection.resources.map((resource) => resource.size_mb > 0 ? resource.size_mb * 1024 * 1024 : null)) : null)
    }
    selectedTiers.forEach((tier, categorySlug) => {
      const category = categories?.find((item) => item.slug === categorySlug)
      const resources = category ? resolveTierResources(tier, category.tiers) : []
      sizes.push(resources.length ? sumKnownSizes(resources.map((resource) => resource.size_mb && resource.size_mb > 0 ? resource.size_mb * 1024 * 1024 : null)) : null)
    })
    for (const modelName of selectedAiModels) {
      const model = recommendedModels?.find((item) => item.name === modelName)
      sizes.push(parseCatalogSize(model?.tags?.[0]?.size))
    }
    if (selectedWikipedia && selectedWikipedia !== 'none') {
      const option = wikipediaState?.options.find((item) => item.id === selectedWikipedia)
      sizes.push(option && option.size_mb > 0 ? option.size_mb * 1024 * 1024 : null)
    }
    return { bytes: sumKnownSizes(sizes), unknown: sizes.filter((size) => size === null).length }
  }, [selectedMapCollections, selectedTiers, selectedAiModels, selectedWikipedia, mapCollections, categories, recommendedModels, wikipediaState])

  const toggleMapCollection = (slug: string) => {
    setSelectedMapCollections((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    )
  }

  const toggleAiModel = (modelName: string) => {
    setSelectedAiModels((prev) =>
      prev.includes(modelName) ? prev.filter((m) => m !== modelName) : [...prev, modelName]
    )
  }

  // Category/tier handlers
  const handleCategoryClick = (category: CategoryWithStatus) => {
    if (!isOnline) return
    setActiveCategory(category)
    setTierModalOpen(true)
  }

  const handleTierSelect = (category: CategoryWithStatus, tier: SpecTier) => {
    setSelectedTiers((prev) => {
      const newMap = new Map(prev)
      // If same tier is selected, deselect it
      if (prev.get(category.slug)?.slug === tier.slug) {
        newMap.delete(category.slug)
      } else {
        newMap.set(category.slug, tier)
      }
      return newMap
    })
  }

  const closeTierModal = () => {
    setTierModalOpen(false)
    setActiveCategory(null)
  }

  const canProceedToNextStep = () => {
    return currentStep < 4
  }

  const handleNext = () => {
    if (currentStep < 4) {
      setCurrentStep((prev) => (prev + 1) as WizardStep)
    }
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as WizardStep)
    }
  }

  const handleFinish = async () => {
    setOperationError(null)
    setOperationStatus(null)
    setCancelRemaining(false)
    cancelRemainingRef.current = false

    const hasDownloads = selectedMapCollections.length > 0 || selectedTiers.size > 0 || selectedAiModels.length > 0 || Boolean(selectedWikipedia && selectedWikipedia !== 'none' && selectedWikipedia !== wikipediaState?.currentSelection?.optionId)
    if (!isOnline && hasDownloads) {
      addNotification({
        type: 'error',
        message: 'Connect to the internet before starting these downloads. You can still review services and storage offline.',
      })
      return
    }

    if (selectedServices.includes(SERVICE_NAMES.OLLAMA) && remoteOllamaEnabled && !remoteOllamaUrl.trim()) {
      const message = 'Enter a remote AI server URL or turn off remote AI setup before continuing.'
      setRemoteOllamaUrlError(message)
      setOperationError(message)
      return
    }

    if (!window.confirm('Apply the selected storage assignments and start the listed downloads? Existing files will not be moved or deleted.')) return

    setIsProcessing(true)

    try {
      const assignmentsChanged = JSON.stringify(draftAssignments) !== JSON.stringify(props.system.storage.assignments)
      if (assignmentsChanged) {
        setOperationStatus('Saving the selected storage destinations…')
        const storageResult = await api.updateStorageAssignments(draftAssignments) as { success?: boolean; message?: string } | undefined
        if (!storageResult || storageResult.success === false) {
          throw new Error(storageResult?.message || 'Storage destinations could not be saved. Review the assignments and try again.')
        }
      }

      if (selectedServices.includes(SERVICE_NAMES.OLLAMA) && remoteOllamaEnabled && remoteOllamaUrl) {
        setOperationStatus('Checking the remote AI connection…')
        const remoteResult = await api.configureRemoteOllama(remoteOllamaUrl)
        if (!remoteResult?.success) {
          const msg = remoteResult?.message || 'The remote AI service could not be configured.'
          setRemoteOllamaUrlError(msg)
          throw new Error(msg)
        }
      }

      const operations: Array<{ label: string; run: () => Promise<unknown> }> = []
      selectedMapCollections.forEach((slug) => {
        const collection = mapCollections?.find((item) => item.slug === slug)
        operations.push({ label: `Map collection: ${collection?.name ?? slug}`, run: () => api.downloadMapCollection(slug) })
      })
      selectedTiers.forEach((tier, categorySlug) => {
        const category = categories?.find((item) => item.slug === categorySlug)
        operations.push({ label: `${category?.name ?? categorySlug}: ${tier.name}`, run: () => api.downloadCategoryTier(categorySlug, tier.slug) })
      })
      selectedAiModels.forEach((modelName) => operations.push({ label: `AI model: ${modelName}`, run: () => api.downloadModel(modelName) }))
      if (selectedWikipedia && selectedWikipedia !== wikipediaState?.currentSelection?.optionId) {
        const option = wikipediaState?.options.find((item) => item.id === selectedWikipedia)
        operations.push({ label: `Reference archive: ${option?.name ?? selectedWikipedia}`, run: () => api.selectWikipedia(selectedWikipedia) })
      }

      let started = 0
      for (let index = 0; index < operations.length; index++) {
        if (cancelRemainingRef.current) break
        const operation = operations[index]
        setOperationStatus(`Submitting ${index + 1} of ${operations.length}: ${operation.label}`)
        const result = await operation.run() as { success?: boolean; message?: string } | undefined
        if (!result || result.success === false) throw new Error(result?.message || `${operation.label} could not be started. Check the service status and available storage, then try again.`)
        started++
      }

      if (cancelRemainingRef.current) {
        setOperationStatus(`Stopped before submitting remaining requests. ${started} request(s) were submitted; manage or cancel their downloads from Downloads.`)
        if (started > 0) router.visit('/easy-setup/complete')
        return
      }

      if (operations.length > 0) {
        addNotification({ type: 'success', message: `${started} download request(s) submitted to the existing OFFGRID services.` })
        router.visit('/easy-setup/complete')
      } else {
        const nextSetup = selectedCapabilities.find((capability) => capability.setupPath && capabilityAvailability(capability) !== 'ready')
        addNotification({ type: 'success', message: assignmentsChanged ? 'Storage destinations saved. No content downloads were selected.' : 'Your selections are ready. No downloads or service changes were requested.' })
        router.visit(nextSetup?.setupPath ?? '/home')
      }
    } catch (error) {
      console.error('Error during setup:', error)
      setOperationError(error instanceof Error ? error.message : 'The requested setup action failed. No unconfirmed operation was started.')
      setOperationStatus(null)
    } finally {
      setIsProcessing(false)
    }
  }

  const stopAddingRequests = () => {
    cancelRemainingRef.current = true
    setCancelRemaining(true)
  }

  const refreshManifests = useMutation({
    mutationFn: () => api.refreshManifests(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CURATED_MAP_COLLECTIONS_KEY] })
      queryClient.invalidateQueries({ queryKey: [CURATED_CATEGORIES_KEY] })
    },
  })

  // Scroll to top when step changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [currentStep])

  // Refresh manifests on mount to ensure we have latest data
  useEffect(() => {
    if (isOnline && !refreshManifests.isPending) {
      refreshManifests.mutate()
    }
  }, [isOnline]) // eslint-disable-line react-hooks/exhaustive-deps

  // Set Easy Setup as visited when user lands on this page
  useEffect(() => {
    const markAsVisited = async () => {
      try {
        await api.updateSetting('ui.hasVisitedEasySetup', 'true')
      } catch (error) {
        // Silent fail - this is non-critical
        console.warn('Failed to mark Easy Setup as visited:', error)
      }
    }

    markAsVisited()
  }, [])

  const renderStepIndicator = () => {
    const steps = [
      { number: 1, label: 'Apps' },
      { number: 2, label: 'Maps' },
      { number: 3, label: 'Content' },
      { number: 4, label: 'Review' },
    ]

    return (
      <nav aria-label="Progress" className="px-6 pt-6">
        <ol
          role="list"
          className="divide-y divide-border-default rounded-md md:flex md:divide-y-0 md:justify-between border border-desert-green"
        >
          {steps.map((step, stepIdx) => (
            <li key={step.number} className="relative md:flex-1 md:flex md:justify-center">
              {currentStep > step.number ? (
                <div className="group flex w-full items-center md:justify-center">
                  <span className="flex items-center px-6 py-2 text-sm font-medium">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-desert-green">
                      <IconCheck aria-hidden="true" className="size-6 text-on-primary" />
                    </span>
                    <span className="ml-4 text-lg font-medium text-text-primary">{step.label}</span>
                  </span>
                </div>
              ) : currentStep === step.number ? (
                <div
                  aria-current="step"
                  className="flex items-center px-6 py-2 text-sm font-medium md:justify-center"
                >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-brand-primary bg-brand-primary">
                    <span className="text-on-primary">{step.number}</span>
                  </span>
                  <span className="ml-4 text-lg font-medium text-desert-green">{step.label}</span>
                </div>
              ) : (
                <div className="group flex items-center md:justify-center">
                  <span className="flex items-center px-6 py-2 text-sm font-medium">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-border-default">
                      <span className="text-text-muted">{step.number}</span>
                    </span>
                    <span className="ml-4 text-lg font-medium text-text-muted">{step.label}</span>
                  </span>
                </div>
              )}

              {stepIdx !== steps.length - 1 ? (
                <>
                  {/* Arrow separator for lg screens and up */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 right-0 hidden h-full w-5 md:block"
                  >
                    <svg
                      fill="none"
                      viewBox="0 0 22 80"
                      preserveAspectRatio="none"
                      className={`size-full ${currentStep > step.number ? 'text-desert-green' : 'text-text-muted'}`}
                    >
                      <path
                        d="M0 -2L20 40L0 82"
                        stroke="currentcolor"
                        vectorEffect="non-scaling-stroke"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </>
              ) : null}
            </li>
          ))}
        </ol>
      </nav>
    )
  }

  // Check if a capability is selected (all its services are in selectedServices)
  const isCapabilitySelected = (capability: Capability) => {
    return capability.services.every((service) => selectedServices.includes(service))
  }

  // Check if a capability is already installed (all its services are installed)
  const isCapabilityInstalled = (capability: Capability) => {
    return capabilityAvailability(capability) === 'ready'
  }

  const toggleCapability = (capability: Capability) => {
    if (capabilityAvailability(capability) === 'unsupported') return

    const isSelected = isCapabilitySelected(capability)
    if (isSelected) {
      setSelectedServices((prev) => prev.filter((s) => !capability.services.includes(s)))
      if (capability.id === 'maps') setSelectedMapCollections([])
      if (capability.id === 'information') { setSelectedTiers(new Map()); setSelectedWikipedia(null) }
      if (capability.id === 'ai') setSelectedAiModels([])
    } else {
      setSelectedServices((prev) => [...new Set([...prev, ...capability.services])])
    }
  }

  const selectProfile = (profileId: EasySetupProfileId) => {
    const profile = EASY_SETUP_PROFILES.find((item) => item.id === profileId)
    if (!profile) return
    setSelectedProfile(profileId)
    setSelectedServices(profile.capabilities.flatMap((id) => ALL_CAPABILITIES.find((item) => item.id === id)?.services ?? []))
    if (!profile.capabilities.includes('maps')) setSelectedMapCollections([])
    if (!profile.capabilities.includes('information')) { setSelectedTiers(new Map()); setSelectedWikipedia(null) }
    if (!profile.capabilities.includes('ai')) setSelectedAiModels([])
  }

  const renderCapabilityCard = (capability: Capability) => {
    const selected = isCapabilitySelected(capability)
    const state = capabilityAvailability(capability)
    const unavailable = state === 'unsupported'
    const Icon = ({ maps: IconMap, filemanager: IconFolder, books: IconBook2, notes: IconNotes, information: IconBooks, education: IconSchool, ai: IconRobot, datatools: IconChefHat, retro: IconDeviceGamepad2, translation: IconLanguage } as const)[capability.id as 'maps' | 'filemanager' | 'books' | 'notes' | 'information' | 'education' | 'ai' | 'datatools' | 'retro' | 'translation'] ?? IconInfoCircle
    const extraStatus = capability.id === 'books'
      ? `${props.system.documents.available} indexed PDF/EPUB document(s)`
      : capability.id === 'translation'
        ? `${props.system.translation.installedDirections} language direction(s) installed · ${props.system.translation.directionCount} available`
        : null

    return (
      <button
        key={capability.id}
        type="button"
        aria-pressed={selected}
        disabled={unavailable || isProcessing}
        onClick={() => toggleCapability(capability)}
        className={classNames(
          'min-w-0 w-full rounded-card border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
          selected ? 'border-brand-primary bg-brand-primary text-on-primary' : 'border-border-subtle bg-surface-primary text-text-primary hover:border-brand-primary',
          unavailable && 'cursor-not-allowed opacity-60'
        )}
      >
        <div className="flex items-start gap-3">
          <span className={classNames('flex size-10 shrink-0 items-center justify-center rounded-control', selected ? 'bg-surface-primary/15' : 'bg-surface-secondary')}><Icon size={22} className={selected ? 'text-on-primary' : 'text-brand-primary'} /></span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{capability.id === 'ai' ? aiAssistantName : capability.name}</span><span className={classNames('rounded-full px-2 py-0.5 text-xs font-medium', selected ? 'bg-surface-primary/15 text-on-primary' : state === 'ready' ? 'bg-state-success/15 text-state-success' : state === 'unsupported' ? 'bg-state-error/10 text-state-error' : 'bg-surface-secondary text-text-secondary')}>{capabilityStatusLabel(capability)}</span></span>
            <span className={classNames('mt-1 block text-xs', selected ? 'text-on-primary/80' : 'text-text-muted')}>{capability.technicalName}</span>
            <span className={classNames('mt-2 block text-sm', selected ? 'text-on-primary' : 'text-text-secondary')}>{capability.description}</span>
            <span className={classNames('mt-2 block text-xs', selected ? 'text-on-primary/80' : 'text-text-muted')}>{[extraStatus, ...capability.features].filter(Boolean).join(' · ')}</span>
          </span>
          <span className={classNames('flex size-6 shrink-0 items-center justify-center rounded-full border', selected ? 'border-white bg-white text-brand-primary' : 'border-border-default text-transparent')}><IconCheck size={16} /></span>
        </div>
      </button>
    )
  }

  const renderStep1 = () => {
    return (
      <div className="space-y-7">
        <header className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[.16em] text-brand-primary">Choose a starting point</p><h2 className="mt-1 text-2xl font-display font-bold text-text-primary">Shape your Digital Basecamp</h2><p className="mt-2 text-sm text-text-secondary">Profiles are editable suggestions. Existing services stay in place, and no content is downloaded until you review and confirm.</p></header>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {EASY_SETUP_PROFILES.map((profile) => <button key={profile.id} type="button" aria-pressed={selectedProfile === profile.id} onClick={() => selectProfile(profile.id)} className={classNames('rounded-card border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary', selectedProfile === profile.id ? 'border-brand-primary bg-brand-primary text-on-primary' : 'border-border-subtle bg-surface-primary text-text-primary hover:border-brand-primary')}><span className="font-semibold">{profile.name}</span><span className={classNames('mt-2 block text-sm', selectedProfile === profile.id ? 'text-on-primary/90' : 'text-text-secondary')}>{profile.description}</span></button>)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-semibold text-text-primary">Capabilities</h3><p className="text-sm text-text-muted">Installed features are recognized. Optional engines open their existing setup screens.</p></div><StyledButton variant="outline" size="sm" onClick={() => router.visit('/settings/apps')}>Manage services</StyledButton></div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{ALL_CAPABILITIES.map(renderCapabilityCard)}</div>
        {selectedServices.includes(SERVICE_NAMES.OLLAMA) && !isCapabilityInstalled(OPTIONAL_CAPABILITIES.find((item) => item.id === 'ai')!) && <section className="max-w-2xl space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4"><label className="flex items-start gap-3 text-sm text-text-primary"><input type="checkbox" checked={remoteOllamaEnabled} onChange={(event) => { setRemoteOllamaEnabled(event.target.checked); setRemoteOllamaUrlError(null) }} /><span>Use an existing remote Ollama server. OFFGRID will only store its address; models remain on that server.</span></label>{remoteOllamaEnabled && <div><label htmlFor="remote-ollama-url" className="text-sm font-medium">Ollama server address</label><input id="remote-ollama-url" type="url" value={remoteOllamaUrl} onChange={(event) => { setRemoteOllamaUrl(event.target.value); setRemoteOllamaUrlError(null) }} placeholder="http://192.168.1.100:11434" className="mt-1 w-full rounded-control border border-border-default bg-surface-primary px-3 py-2 text-text-primary" />{remoteOllamaUrlError && <p role="alert" className="mt-1 text-sm text-state-error">{remoteOllamaUrlError}</p>}</div>}</section>}
      </div>
    )
  }

  const renderStep2 = () => (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <h2 className="text-3xl font-bold text-text-primary mb-2">Choose Map Regions</h2>
        <p className="text-text-secondary">
          Select map region collections to download for offline use. You can always download more
          regions later.
        </p>
      </div>
      {isLoadingMaps ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner />
        </div>
              ) : mapCatalogError ? (
        <Alert title="Map catalog unavailable" message="Previously cached map information may be unavailable on this device. You can continue without selecting a region and add maps later from Maps." type="warning" variant="bordered" />
      ) : mapCollections && mapCollections.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mapCollections.map((collection) => (
            <div
              key={collection.slug}
              onClick={() => (isOnline || selectedMapCollections.includes(collection.slug)) && !collection.all_installed && toggleMapCollection(collection.slug)}
              className={classNames(
                'relative',
                selectedMapCollections.includes(collection.slug) &&
                'ring-4 ring-desert-green rounded-lg',
                collection.all_installed && 'opacity-75',
                !isOnline && !selectedMapCollections.includes(collection.slug) && 'opacity-50 cursor-not-allowed'
              )}
            >
              <CuratedCollectionCard collection={collection} />
              {selectedMapCollections.includes(collection.slug) && (
                <div className="absolute right-2 top-2 rounded-full bg-brand-primary p-1">
                  <IconCheck size={32} className="text-on-primary" />
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <p className="text-text-secondary text-lg">No map collections are available offline. Continue and add regions later from Maps.</p>
        </div>
      )}
    </div>
  )

  const renderStep3 = () => {
    // Check if AI or Information capabilities are selected OR already installed
    const isAiSelected = selectedServices.includes(SERVICE_NAMES.OLLAMA) ||
      installedServices.some((s) => s.service_name === SERVICE_NAMES.OLLAMA)
    const isInformationSelected = selectedServices.includes(SERVICE_NAMES.KIWIX) ||
      installedServices.some((s) => s.service_name === SERVICE_NAMES.KIWIX)

    return (
      <div className="space-y-6">
        <div className="text-center mb-6">
          <h2 className="text-3xl font-bold text-text-primary mb-2">Choose Content</h2>
          <p className="text-text-secondary">
            {isAiSelected && isInformationSelected
              ? 'Select AI models and content categories for offline use.'
              : isAiSelected
                ? 'Select AI models to download for offline use.'
                : isInformationSelected
                  ? 'Select content categories for offline knowledge.'
                  : 'Configure content for your selected capabilities.'}
          </p>
          <p className="mx-auto mt-2 max-w-3xl text-sm text-text-muted">{EASY_SETUP_PROFILES.find((profile) => profile.id === selectedProfile)?.contentGuidance}</p>
        </div>

        {/* AI Model Selection - Only show if AI capability is selected */}
        {isAiSelected && (
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-surface-primary border border-border-subtle flex items-center justify-center shadow-sm">
                <IconCpu className="w-6 h-6 text-text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-text-primary">AI Models</h3>
                <p className="text-sm text-text-muted">Select models to download for offline AI</p>
              </div>
            </div>
            {remoteOllamaEnabled && remoteOllamaUrl ? (
              <Alert
                title="Remote Ollama selected"
                message="Models are managed on the remote machine. You can add models from Settings > AI Assistant after setup, note this is only supported when using Ollama, not LM Studio and other OpenAI API software."
                type="info"
                variant="bordered"
              />
            ) : isLoadingRecommendedModels ? (
              <div className="flex justify-center py-12">
                <LoadingSpinner />
              </div>
            ) : recommendedModels && recommendedModels.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {recommendedModels.map((model) => (
                  <div
                    key={model.name}
                    onClick={() => isOnline && toggleAiModel(model.name)}
                    className={classNames(
                      'p-4 rounded-lg border-2 transition-all cursor-pointer',
                      selectedAiModels.includes(model.name)
                        ? 'border-desert-green bg-desert-green shadow-md'
                        : 'border-desert-stone-light bg-surface-primary hover:border-desert-green hover:shadow-sm',
                      !isOnline && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h4
                          className={classNames(
                            'text-lg font-semibold mb-1',
                            selectedAiModels.includes(model.name) ? 'text-on-primary' : 'text-text-primary'
                          )}
                        >
                          {model.name}
                        </h4>
                        <p
                          className={classNames(
                            'text-sm mb-2',
                            selectedAiModels.includes(model.name) ? 'text-on-primary' : 'text-text-secondary'
                          )}
                        >
                          {model.description}
                        </p>
                        {model.tags?.[0]?.size && (
                          <div
                            className={classNames(
                              'text-xs',
                              selectedAiModels.includes(model.name)
                                ? 'text-green-100'
                                : 'text-text-muted'
                            )}
                          >
                            Size: {model.tags[0].size}
                          </div>
                        )}
                      </div>
                      <div
                        className={classNames(
                          'ml-4 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all flex-shrink-0',
                          selectedAiModels.includes(model.name)
                            ? 'border-white bg-white'
                            : 'border-desert-stone'
                        )}
                      >
                        {selectedAiModels.includes(model.name) && (
                          <IconCheck size={16} className="text-desert-green" />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 bg-surface-secondary rounded-lg">
                <p className="text-text-secondary">The model catalog is unavailable. Existing models are unchanged; you can add a model later from Settings → AI Models.</p>
              </div>
            )}
          </div>
        )}

        {/* Wikipedia Selection - Only show if Information capability is selected */}
        {isInformationSelected && (
          <>
            {/* Divider between AI Models and Wikipedia */}
            {isAiSelected && <hr className="my-8 border-border-subtle" />}

            <div className="mb-8">
              {isLoadingWikipedia ? (
                <div className="flex justify-center py-12">
                  <LoadingSpinner />
                </div>
              ) : wikipediaState && wikipediaState.options.length > 0 ? (
                <WikipediaSelector
                  options={wikipediaState.options}
                  currentSelection={wikipediaState.currentSelection}
                  selectedOptionId={selectedWikipedia}
                  onSelect={(optionId) => { if (optionId !== 'none') setSelectedWikipedia(optionId) }}
                  disabled={false}
                />
              ) : <Alert title="Archive catalog unavailable" message="No archive is selected or changed. Continue offline and browse the Information Library when a catalog is available." type="warning" variant="bordered" />}
            </div>
          </>
        )}

        {/* Curated Categories with Tiers - Only show if Information capability is selected */}
        {isInformationSelected && (
          <>
            {/* Divider between Wikipedia and Additional Content */}
            <hr className="my-8 border-border-subtle" />

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-surface-primary border border-border-subtle flex items-center justify-center shadow-sm">
                <IconBooks className="w-6 h-6 text-text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-text-primary">Additional Content</h3>
                <p className="text-sm text-text-muted">Curated collections for offline reference</p>
              </div>
            </div>

            {isLoadingCategories ? (
              <div className="flex justify-center py-12">
                <LoadingSpinner />
              </div>
            ) : zimCatalogError ? (
              <Alert title="Reference catalog unavailable" message="You can continue without selecting archives. Existing downloads are preserved and can be managed in the Information Library later." type="warning" variant="bordered" />
            ) : categories && categories.length > 0 ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {categories.map((category) => (
                    <CategoryCard
                      key={category.slug}
                      category={category}
                      selectedTier={selectedTiers.get(category.slug) || null}
                      onClick={handleCategoryClick}
                    />
                  ))}
                </div>

                {/* Tier Selection Modal */}
                <TierSelectionModal
                  isOpen={tierModalOpen}
                  onClose={closeTierModal}
                  category={activeCategory}
                  selectedTierSlug={
                    activeCategory
                      ? selectedTiers.get(activeCategory.slug)?.slug || activeCategory.installedTierSlug
                      : null
                  }
                  onSelectTier={handleTierSelect}
                />
              </>
            ) : <p className="text-sm text-text-muted">No reference collections are currently available.</p>}

          </>
        )}

        {/* Show message if no capabilities requiring content are selected */}
        {!isAiSelected && !isInformationSelected && (
          <div className="text-center py-12">
            <p className="text-text-secondary text-lg">
              No content-based capabilities selected. You can skip this step or go back to select
              capabilities that require content.
            </p>
          </div>
        )}
        {!isOnline && <Alert title="Offline mode" message="Catalogs that are already cached may still be shown. New downloads cannot start offline; you can review this setup and add content later." type="info" variant="bordered" />}
      </div>
    )
  }

  const renderStep4 = () => {
    const profile = EASY_SETUP_PROFILES.find((item) => item.id === selectedProfile)
    const storageCategories = [...new Set(selectedCapabilities.flatMap((capability) => capability.storageCategories ?? []))]
    const assignmentsChanged = JSON.stringify(draftAssignments) !== JSON.stringify(props.system.storage.assignments)
    const selectedDownloadCount = selectedMapCollections.length + selectedTiers.size + selectedAiModels.length + Number(Boolean(selectedWikipedia && selectedWikipedia !== 'none' && selectedWikipedia !== wikipediaState?.currentSelection?.optionId))

    return (
      <div className="space-y-6">
        <header><p className="text-xs font-bold uppercase tracking-[.16em] text-brand-primary">Final review</p><h2 className="mt-1 text-2xl font-display font-bold text-text-primary">Review before continuing</h2><p className="mt-2 text-sm text-text-secondary">Nothing starts until you confirm. Existing files and installed services are not removed or moved.</p></header>

        <section className="rounded-card border border-border-subtle bg-surface-primary p-4"><h3 className="font-semibold text-text-primary">Starting profile: {profile?.name ?? 'Custom'}</h3><p className="mt-1 text-sm text-text-muted">{profile?.description}</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{selectedCapabilities.map((capability) => <div key={capability.id} className="flex min-w-0 items-center justify-between gap-3 rounded-control bg-surface-secondary p-3"><span className="min-w-0 text-sm font-medium text-text-primary">{capability.id === 'ai' ? aiAssistantName : capability.name}</span><span className="shrink-0 text-xs text-text-muted">{capabilityStatusLabel(capability)}</span>{capability.setupPath && capabilityAvailability(capability) !== 'ready' && <button type="button" className="shrink-0 text-xs font-semibold text-brand-primary underline" onClick={() => router.visit(capability.setupPath!)}>Open setup</button>}</div>)}</div><p className="mt-3 text-xs text-text-muted">Feature selection does not claim an engine is installed. Engine setup uses the linked Settings workflow; content estimates below come only from catalog metadata.</p></section>

        {selectedDownloadCount > 0 && <section className="rounded-card border border-border-subtle bg-surface-primary p-4"><h3 className="font-semibold text-text-primary">Content requests ({selectedDownloadCount})</h3><ul className="mt-3 space-y-2 text-sm text-text-secondary">
          {selectedMapCollections.map((slug) => <li key={slug}>Map: {mapCollections?.find((item) => item.slug === slug)?.name ?? slug}</li>)}
          {Array.from(selectedTiers.entries()).map(([categorySlug, tier]) => <li key={categorySlug}>Reference collection: {categories?.find((item) => item.slug === categorySlug)?.name ?? categorySlug} — {tier.name}</li>)}
          {selectedAiModels.map((name) => <li key={name}>AI model: {name}</li>)}
          {selectedWikipedia && selectedWikipedia !== 'none' && selectedWikipedia !== wikipediaState?.currentSelection?.optionId && <li>Wikipedia archive: {wikipediaState?.options.find((item) => item.id === selectedWikipedia)?.name ?? selectedWikipedia}</li>}
        </ul><div className="mt-4 rounded-control bg-surface-secondary p-3 text-sm"><p className="font-medium text-text-primary">Estimated download data: {formatEasyBytes(selectedContentBytes.bytes)} known from catalog metadata</p>{selectedContentBytes.unknown > 0 && <p className="mt-1 text-text-muted">Size is missing for {selectedContentBytes.unknown} selection(s); the total is incomplete.</p>}<p className="mt-1 text-text-muted">Temporary extraction overhead is not reported consistently by these catalogs. Leave additional space beyond the download estimate.</p></div></section>}

        {storageCategories.length > 0 && <section className="space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold text-text-primary">Storage destinations</h3><p className="mt-1 text-sm text-text-muted">Choose among currently configured folders. Assignments are saved after confirmation; files are never moved.</p></div><button type="button" onClick={() => router.visit('/settings/storage')} className="text-sm font-semibold text-brand-primary underline">Manage storage</button></div>{storageCategories.map((category) => {
            const dirs = props.system.storage.directories.filter((directory) => directory.category === category)
            const assigned = draftAssignments[category] ?? []
            const label = category === 'roms' ? 'ROMs' : category === 'books' ? 'Books' : category === 'documents' ? 'Documents' : 'Translation Models'
            return <div key={category} className="rounded-control border border-border-subtle p-3"><p className="text-sm font-semibold text-text-primary">{label}</p><div className="mt-2 flex flex-wrap gap-2">{assigned.map((locationId) => {
              const directory = dirs.find((item) => item.locationId === locationId)
              return <span key={locationId} className="rounded-full bg-surface-secondary px-3 py-1 text-xs text-text-secondary">{directory?.label ?? `${locationId} · saved location unavailable`}{directory && ` · ${directory.state}${directory.readOnly ? ' · read-only' : ''}`}</span>
            })}{assigned.length === 0 && <span className="text-xs text-state-warning">No configured destination</span>}</div><label className="mt-3 block text-xs font-medium text-text-secondary">Add an available folder</label><select value="" onChange={(event) => { const locationId = event.currentTarget.value; if (locationId) setDraftAssignments((current) => ({ ...current, [category]: [...new Set([...(current[category] ?? []), locationId])] })) }} className="mt-1 w-full max-w-xl rounded-control border border-border-default bg-surface-primary px-3 py-2 text-sm text-text-primary"><option value="">Select a configured folder…</option>{dirs.filter((directory) => directory.state === 'available' && !directory.readOnly && !assigned.includes(directory.locationId)).map((directory) => <option key={directory.locationId} value={directory.locationId}>{directory.label} · {props.system.storage.volumes.find((volume) => volume.id === directory.physicalVolumeId)?.label ?? 'Storage'}</option>)}</select>{assigned.length > 1 && <div className="mt-2 flex flex-wrap gap-2">{assigned.map((locationId) => <button key={locationId} type="button" onClick={() => setDraftAssignments((current) => ({ ...current, [category]: (current[category] ?? []).filter((id) => id !== locationId) }))} className="text-xs text-state-error underline">Remove {dirs.find((item) => item.locationId === locationId)?.label ?? locationId} assignment</button>)}</div>}</div>
          })}{assignmentsChanged && <p className="text-sm text-state-warning">Storage changes will be saved only after you confirm this review.</p>}</section>}

        <section className="space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4"><div><h3 className="font-semibold text-text-primary">Physical storage</h3><p className="text-sm text-text-muted">Capacity is counted once per physical device, even when it contains several OFFGRID folders.</p></div><div className="grid gap-3 sm:grid-cols-2">{props.system.storage.volumes.map((volume) => <article key={volume.id} className="rounded-control border border-border-subtle bg-surface-secondary p-3"><p className="font-medium text-text-primary">{volume.kind === 'removable' ? 'microSD card' : 'Internal storage'}</p><p className="mt-1 text-sm text-text-secondary">{volume.state === 'available' ? `${formatEasyBytes(volume.availableBytes)} available of ${formatEasyBytes(volume.totalBytes)}` : `Capacity unavailable · ${volume.state}`}</p></article>)}{props.system.storage.volumes.length === 0 && <p className="text-sm text-text-muted">Storage capacity could not be read right now.</p>}</div>{selectedContentBytes.bytes > 0 && <p className="text-sm text-text-secondary">Known selected downloads: {formatEasyBytes(selectedContentBytes.bytes)}. Downloads use each service’s existing storage configuration; Easy Setup cannot safely compare this combined estimate with one volume.</p>}<p className="text-xs text-text-muted">Engine installation sizes and temporary extraction overhead are not consistently exposed by the native service catalogs, so they are not included in this estimate.</p></section>

        {!isOnline && selectedDownloadCount > 0 && <Alert title="Downloads paused while offline" message="Your choices are saved in this review only. Connect to the internet before confirming downloads; you can reopen Easy Setup later." type="warning" variant="bordered" />}
        {selectedCapabilities.some((capability) => capability.setupPath && capabilityAvailability(capability) !== 'ready') && <Alert title="Some features need setup" message="Easy Setup will not report an engine as installed unless its existing setup workflow confirms it. Use the Open setup links above after this review." type="info" variant="bordered" />}
        {operationStatus && <p role="status" className="rounded-control border border-border-subtle bg-surface-secondary p-3 text-sm text-text-secondary">{operationStatus}</p>}
        {operationError && <p role="alert" className="rounded-control border border-state-error p-3 text-sm text-state-error">{operationError}</p>}
      </div>
    )
  }

  return (
    <AppLayout>
      <Head title="Easy Setup Wizard" />
      {!isOnline && (
        <Alert
          title="No Internet Connection"
          message="You can review services and storage offline. Catalog content can be downloaded after connectivity returns."
          type="warning"
          variant="solid"
          className="mb-8"
        />
      )}
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-surface-primary rounded-md shadow-md">
          {renderStepIndicator()}
          <div className="p-6 min-h-fit">
            {currentStep === 1 && renderStep1()}
            {currentStep === 2 && renderStep2()}
            {currentStep === 3 && renderStep3()}
            {currentStep === 4 && renderStep4()}

            <div className="flex justify-between mt-8 pt-4 border-t border-desert-stone-light">
              <div className="flex space-x-4 items-center">
                {currentStep > 1 && (
                  <StyledButton
                    onClick={handleBack}
                    disabled={isProcessing}
                    variant="outline"
                    icon="IconChevronLeft"
                  >
                    Back
                  </StyledButton>
                )}

                <p className="text-sm text-text-secondary">
                  {selectedCapabilities.length} {selectedCapabilities.length === 1 ? 'capability' : 'capabilities'}
                  , {selectedMapCollections.length} map region
                  {selectedMapCollections.length !== 1 && 's'}, {selectedTiers.size}{' '}
                  content categor{selectedTiers.size !== 1 ? 'ies' : 'y'},{' '}
                  {selectedAiModels.length} AI model{selectedAiModels.length !== 1 && 's'} selected
                </p>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                {isProcessing && <StyledButton onClick={stopAddingRequests} disabled={cancelRemaining} variant="outline">{cancelRemaining ? 'Stopping…' : 'Stop adding requests'}</StyledButton>}
                <StyledButton
                  onClick={() => router.visit('/home')}
                  disabled={isProcessing}
                  variant="outline"
                >
                  Cancel & Go to Home
                </StyledButton>

                {currentStep < 4 ? (
                  <StyledButton
                    onClick={handleNext}
                    disabled={!canProceedToNextStep() || isProcessing}
                    variant="primary"
                    icon="IconChevronRight"
                  >
                    Next
                  </StyledButton>
                ) : (
                  <StyledButton
                    onClick={handleFinish}
                    disabled={isProcessing || (!isOnline && (selectedMapCollections.length > 0 || selectedTiers.size > 0 || selectedAiModels.length > 0 || Boolean(selectedWikipedia && selectedWikipedia !== 'none')) ) || !anySelectionMade}
                    loading={isProcessing}
                    variant="success"
                    icon="IconCheck"
                  >
                    Confirm selections
                  </StyledButton>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
