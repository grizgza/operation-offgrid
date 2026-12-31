package com.glowview.offgrid

enum class ComponentState { COMPATIBLE, MISSING, INCOMPATIBLE, UNKNOWN }

data class ComponentReport(val states: Map<String, ComponentState>, val busy: Boolean) {
    val ready get() = !busy && states.values.all { it == ComponentState.COMPATIBLE }
    val canInstall get() = !busy && states.values.any { it == ComponentState.MISSING } &&
        states.values.all { it == ComponentState.COMPATIBLE || it == ComponentState.MISSING }
    val missing get() = states.filterValues { it == ComponentState.MISSING }.keys

    companion object {
        val required = setOf("node", "redis", "python", "curl", "tar", "util-linux", "findutils", "gawk", "coreutils", "libc++")
        fun parse(text: String): ComponentReport? {
            val rows = text.lineSequence().filter { it.isNotBlank() }.map { it.split("=", limit = 2) }.toList()
            if (rows.any { it.size != 2 } || rows.map { it[0] }.distinct().size != rows.size) return null
            val m = rows.associate { it[0] to it[1] }
            if (m.keys != required + setOf("components", "busy") || m["components"] != "1" ||
                m["busy"] !in setOf("yes", "no")) return null
            val states = required.associateWith { key ->
                when (m[key]) {
                    "compatible" -> ComponentState.COMPATIBLE
                    "missing" -> ComponentState.MISSING
                    "incompatible" -> ComponentState.INCOMPATIBLE
                    "unknown" -> ComponentState.UNKNOWN
                    else -> return null
                }
            }
            return ComponentReport(states, m["busy"] == "yes")
        }
        fun failure(exit: Int?): String = when (exit) {
            21 -> "Another component operation is still active. Wait for it to finish, then check again."
            22 -> "An installed component is incompatible or cannot be verified. No replacement was authorized."
            23 -> "The package repository could not be reached. Check your connection and retry."
            25 -> "There is not enough free internal storage. Free space before retrying."
            26 -> "Termux needs package repair or would change existing packages. Setup stopped without approving those changes."
            27 -> "An existing OFFGRID installation or setup was found. Fresh setup was stopped."
            else -> "Component installation did not finish. Check the connection and installed components before retrying."
        }
    }
}
