import os
from django.templatetags.static import static
from kolibri.core.theme_hook import ThemeHook
from kolibri.plugins import KolibriPluginBase
from kolibri.plugins.hooks import register_hook

class OffgridThemePlugin(KolibriPluginBase):
    pass

def scale(base):
    rgb = [int(base[i:i+2], 16) for i in (1, 3, 5)]
    def mix(target, amount):
        return "#" + "".join(f"{round(c * (1-amount) + target * amount):02x}" for c in rgb)
    return {"v_100": mix(255,.85), "v_200": mix(255,.65), "v_300": mix(255,.4),
            "v_400": mix(255,.2), "v_500": base, "v_600": mix(0,.15)}

@register_hook
class OffgridThemeHook(ThemeHook):
    @property
    def theme(self):
        dark = os.environ.get("OFFGRID_THEME_MODE") == "dark"
        primary = "#a4aa72" if dark else "#58633d"
        secondary = "#c5b89a" if dark else "#8b7854"
        page = "#1c2019" if dark else "#f0ede4"
        surface = "#292d23" if dark else "#faf8f1"
        text = "#e8e2d3" if dark else "#292d23"
        icon = static("offgrid_theme/icon-dark.png" if dark else "offgrid_theme/icon-light.png")
        return {
          "brandColors": {"primary": scale(primary), "secondary": scale(secondary)},
          "tokenMapping": {"text": text, "surface": surface, "appBar": page,
             "annotation": "#b5b8a5" if dark else "#626855",
             "fineLine": "#444c39" if dark else "#d2cebf", "focusOutline": primary},
          "appBar": {"background": page, "textColor": text, "topLogo": {"src": icon, "alt": "Operation OFFGRID"}},
          "sideNav": {"title": "Operation OFFGRID", "topLogo": {"src": icon, "alt": "Operation OFFGRID"}},
          "signIn": {"topLogo": {"src": icon, "alt": "Operation OFFGRID"}},
          "logos": [{"src": icon, "content_type": "image/png", "size": "any"}]
        }
