pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "OperationOFFGRIDCompanion"
include(":app")
if (providers.gradleProperty("termuxFixture").orNull == "true") {
    include(":fixtures:termux")
}
