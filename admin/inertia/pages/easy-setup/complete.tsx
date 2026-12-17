import { Head, router } from '@inertiajs/react'
import AppLayout from '~/layouts/AppLayout'
import StyledButton from '~/components/StyledButton'
import Alert from '~/components/Alert'
import useInternetStatus from '~/hooks/useInternetStatus'
import useServiceInstallationActivity from '~/hooks/useServiceInstallationActivity'
import InstallActivityFeed from '~/components/InstallActivityFeed'
import ActiveDownloads from '~/components/ActiveDownloads'
import StyledSectionHeader from '~/components/StyledSectionHeader'

export default function EasySetupWizardComplete() {
  const { isOnline } = useInternetStatus()
  const installActivity = useServiceInstallationActivity()

  return (
    <AppLayout>
      <Head title="Easy Setup Wizard Complete" />
      {!isOnline && (
        <Alert
          title="No Internet Connection"
          message="You are offline. New software and content downloads need an internet connection; existing local features remain available."
          type="warning"
          variant="solid"
          className="mb-8"
        />
      )}
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-surface-primary rounded-md shadow-md p-6">
          <StyledSectionHeader title="Service and Download Activity" className=" mb-4" />
          <InstallActivityFeed
            activity={installActivity}
            className="!shadow-none border-desert-stone-light border"
          />
          <ActiveDownloads withHeader />
          <Alert
            title="Running in the Background"
            message='You can leave this page while submitted downloads continue in the background. The Information Library may be unavailable until its selected archives finish downloading.'
            type="info"
            variant="solid"
            className='mt-12'
          />
          <div className="flex justify-center mt-8 pt-4 border-t border-desert-stone-light">
            <div className="flex flex-wrap justify-center gap-3">
              <StyledButton onClick={() => router.visit('/settings/apps')} icon="IconSettings">
                Manage service setup
              </StyledButton>
              <StyledButton onClick={() => router.visit('/easy-setup')} icon="IconRefresh">
                Add more content
              </StyledButton>
              <StyledButton onClick={() => router.visit('/home')} icon="IconHome">
                Go to Home
              </StyledButton>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
