package com.glowview.offgrid

enum class ComponentState { COMPATIBLE, MISSING, REPAIRABLE, INCOMPATIBLE, UNKNOWN }

enum class PackageAudit { CLEAN, PENDING, UNKNOWN }
data class ComponentReport(val states: Map<String, ComponentState>, val busy: Boolean, val audit: PackageAudit, val nodeReason: String = "") {
    val ready get() = !busy && audit == PackageAudit.CLEAN && states.values.all { it == ComponentState.COMPATIBLE }
    val canInstall get() = !busy && audit == PackageAudit.CLEAN && states.values.any { it == ComponentState.MISSING || it == ComponentState.REPAIRABLE } &&
        states.values.all { it == ComponentState.COMPATIBLE || it == ComponentState.MISSING || it == ComponentState.REPAIRABLE }
    val explanation get() = when (nodeReason) {
        "runtime-update" -> "An installed component needs a compatibility update. OFFGRID will update the required files automatically."
        "runtime-blocked" -> "Node cannot start with the installed C++ runtime, and a safe update is not available. Check the Termux repository and retry."
        "version-unsupported" -> "The installed Node version is unsupported. Review the existing Termux installation before continuing."
        "architecture-unsupported", "abi-unsupported" -> "The installed Node architecture or runtime interface is unsupported."
        "damaged" -> "Node could not start. Its installation may be damaged. Check Termux package health and retry."
        else -> "A required component could not be verified. Check the details and retry."
    }
    val canRepair get() = !busy && audit == PackageAudit.PENDING
    val missing get() = states.filterValues { it == ComponentState.MISSING }.keys

    companion object {
        val required = setOf("node", "redis", "python", "curl", "tar", "util-linux", "findutils", "gawk", "coreutils", "libc++")
        fun parse(text: String): ComponentReport? {
            val rows = text.lineSequence().filter { it.isNotBlank() }.map { it.split("=", limit = 2) }.toList()
            if (rows.any { it.size != 2 } || rows.map { it[0] }.distinct().size != rows.size) return null
            val m = rows.associate { it[0] to it[1] }
            if (m.keys != required + setOf("components", "busy", "audit") || m["components"] != "1" ||
                m["busy"] !in setOf("yes", "no")) return null
            val audit = when (m["audit"]) {
                "clean" -> PackageAudit.CLEAN
                "pending" -> PackageAudit.PENDING
                "unknown" -> PackageAudit.UNKNOWN
                else -> return null
            }
            val states = required.associateWith { key ->
                when (m[key]) {
                    "compatible" -> ComponentState.COMPATIBLE
                    "missing" -> ComponentState.MISSING
                    "runtime-update" -> if (key == "node") ComponentState.REPAIRABLE else return null
                    "runtime-blocked", "version-unsupported", "architecture-unsupported", "abi-unsupported", "damaged" ->
                        if (key == "node") ComponentState.INCOMPATIBLE else return null
                    "incompatible" -> ComponentState.INCOMPATIBLE
                    "unknown" -> ComponentState.UNKNOWN
                    else -> return null
                }
            }
            return ComponentReport(states, m["busy"] == "yes", audit, m["node"].orEmpty())
        }
        fun failure(exit: Int?): String = when (exit) {
            21 -> "Another component operation is still active. Wait for it to finish, then check again."
            22 -> "An installed component is incompatible or cannot be verified. No replacement was authorized."
            23 -> "The package repository could not be reached. Check your connection and retry."
            25 -> "There is not enough free internal storage. Free space before retrying."
            26 -> "The package plan could not be verified. Setup stopped."
            28 -> "Termux has unfinished package configuration. Use the guided configuration repair."
            29 -> "The package plan would downgrade an installed package. Setup stopped."
            30 -> "The package plan would remove a package. Setup stopped."
            31 -> "The package plan includes an unrelated package change. Setup stopped."
            32 -> "The package plan changed during download. Check components and retry."
            33 -> "Termux package configuration could not be completed. Review Termux package health before continuing."
            34 -> "Termux reports broken dependencies. Setup cannot safely resolve them automatically."
            35 -> "The Termux permission configuration changed unexpectedly. Setup stopped."
            36 -> "A required component did not verify after installation."
            37 -> "Termux returned an unrecognized package plan entry. Setup stopped before installing."
            38 -> "The required runtime still could not start after installation. Check the technical details before retrying."
            27 -> "An existing OFFGRID installation or setup was found. Fresh setup was stopped."
            else -> "Component installation did not finish. Check the connection and installed components before retrying."
        }
    }
}
