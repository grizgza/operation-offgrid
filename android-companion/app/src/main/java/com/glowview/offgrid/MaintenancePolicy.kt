package com.glowview.offgrid

import org.json.JSONArray

enum class StorageLevel(val label: String) {
    PREFERRED("Preferred headroom"), NORMAL("Available"), CAUTION("Caution"),
    LOW("Low storage"), CRITICAL("Critical storage")
}

fun storageLevel(bytes: Long): StorageLevel {
    if (bytes < 0) return StorageLevel.CAUTION
    val gib = 1024L * 1024 * 1024
    return when {
        bytes < 5 * gib -> StorageLevel.CRITICAL
        bytes < 10 * gib -> StorageLevel.LOW
        bytes < 20 * gib -> StorageLevel.CAUTION
        bytes < 25 * gib -> StorageLevel.NORMAL
        else -> StorageLevel.PREFERRED
    }
}

data class CatalogItem(val tag: String, val version: String, val notes: String,
    val page: String, val asset: String, val bytes: Long, val sourceHint: String? = null)

data class ReleaseCatalog(val server: CatalogItem? = null, val companion: CatalogItem? = null)

object MaintenanceCatalog {
    private val serverAsset = Regex("""offgrid-managed-([a-f0-9]{7,40})-to-([a-f0-9]{7,40})(?:-v([0-9]+\.[0-9]+\.[0-9]+)|-layout)?\.tar\.gz""")
    private val version = """[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}"""
    private val universalAsset = Regex("""offgrid-server-v($version)-managed\.tar\.gz""")
    private val fallbackAsset = Regex("""offgrid-server-v($version)-to-v($version)-managed\.tar\.gz""")
    private val versionPattern = Regex("""v([0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5})""")
    private val companionTag = Regex("""companion-v([0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5})""")
    fun installedVersion(version: String?): String? = version?.takeUnless { it == "0.0.0" }

    fun newer(candidate: String, current: String?): Boolean {
        fun parts(s: String?) = s?.takeIf { it.matches(Regex("""[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}""")) }
            ?.split('.')?.map { it.toInt() }
        val a = parts(candidate) ?: return false
        val b = parts(current) ?: return false
        return a.zip(b).firstOrNull { it.first != it.second }?.let { it.first > it.second } ?: false
    }

    // Release metadata and filenames are discovery hints only. The server must authenticate
    // the signed manifest and check supportedFrom before any update can be authorized.
    fun parse(json: String, revision: String?, serverVersion: String?, companionVersion: String): ReleaseCatalog {
        val releases = runCatching { JSONArray(json) }.getOrNull() ?: return ReleaseCatalog()
        var server: CatalogItem? = null
        var serverRank = 0
        var companion: CatalogItem? = null
        for (i in 0 until minOf(releases.length(), 50)) {
            val release = releases.optJSONObject(i) ?: continue
            if (release.optBoolean("draft", true) || release.optBoolean("prerelease", true)) continue
            val tag = release.optString("tag_name")
            val sv = versionPattern.matchEntire(tag)?.groupValues?.get(1)
            val cv = companionTag.matchEntire(tag)?.groupValues?.get(1)
            if (sv == null && cv == null) continue
            val assets = release.optJSONArray("assets") ?: continue
            val notes = release.optString("body").filter { it == '\n' || it == '\t' || !it.isISOControl() }.take(4000)
            val page = "https://github.com/grizgza/operation-offgrid/releases/tag/$tag"
            for (j in 0 until minOf(assets.length(), 100)) {
                val asset = assets.optJSONObject(j) ?: continue
                val name = asset.optString("name")
                val bytes = asset.optLong("size", 0)
                if (bytes !in 1..(4L * 1024 * 1024 * 1024)) continue
                val match = serverAsset.matchEntire(name)
                val universal = universalAsset.matchEntire(name)
                val fallback = fallbackAsset.matchEntire(name)
                val validRevision = revision?.matches(Regex("[a-f0-9]{40}")) == true
                val rank = when {
                    !validRevision || sv == null -> 0
                    match != null && revision!!.startsWith(match.groupValues[1]) &&
                        !revision.startsWith(match.groupValues[2]) &&
                        (match.groupValues[3].isEmpty() || match.groupValues[3] == sv) -> 3
                    fallback != null && fallback.groupValues[1] == serverVersion &&
                        fallback.groupValues[2] == sv -> 2
                    universal != null && universal.groupValues[1] == sv -> 1
                    else -> 0
                }
                if (sv != null && rank > 0 && newer(sv, installedVersion(serverVersion)) &&
                    (server == null || newer(sv, server.version) || (sv == server.version && rank > serverRank))) {
                    server = CatalogItem(tag, sv, notes, page, name, bytes, match?.groupValues?.get(1))
                    serverRank = rank
                }
                if (cv != null && name == "offgrid-companion-v$cv.apk" && newer(cv, companionVersion) &&
                    (companion == null || newer(cv, companion.version))) {
                    companion = CatalogItem(tag, cv, notes, page, name, bytes)
                }
            }
        }
        return ReleaseCatalog(server, companion)
    }
}

enum class NoticeAction { ENABLE, REQUEST_PERMISSION, DISABLE }

object NoticePolicy {
    fun action(enable: Boolean, permitted: Boolean, canRequest: Boolean): NoticeAction = when {
        !enable -> NoticeAction.DISABLE
        permitted -> NoticeAction.ENABLE
        canRequest -> NoticeAction.REQUEST_PERMISSION
        else -> NoticeAction.DISABLE
    }
    fun alreadyRecorded(previous: String?, event: String): Boolean = previous == event
}
