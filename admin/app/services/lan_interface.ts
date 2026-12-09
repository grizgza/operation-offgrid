import si from 'systeminformation'

type NetworkInterface = import('systeminformation').Systeminformation.NetworkInterfacesData

const excludedInterface = /(?:^|[^a-z])(rmnet|ccmni|pdp|wwan|cell|tun\d*|tap\d*|utun\d*|wg\d*|ppp\d*|ipsec|tailscale|zerotier|docker|veth|virbr|vbox|vmnet|bridge|dummy|lo\d*)(?:$|[^a-z])/i

function isPrivateIpv4(address: string) {
  const octets = address.split('.').map(Number)
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return false
  const [a, b] = octets
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

export function chooseLanIpv4(interfaces: NetworkInterface[]) {
  const eligible = interfaces.filter((item) => {
    const name = `${item.iface} ${item.ifaceName} ${item.type}`
    const wifi = /^(wlan|wifi)\d*$/i.test(item.iface) || /^(wlan|wifi)\d*$/i.test(item.ifaceName) || /wireless|wifi/i.test(item.type)
    const ethernet = /^(eth|en)\d*$/i.test(item.iface) || /^(eth|en)\d*$/i.test(item.ifaceName) || /wired|ethernet/i.test(item.type)
    const identifiablePhysicalLan = wifi || ethernet
    return item.internal !== true && (item.virtual !== true || identifiablePhysicalLan) && item.operstate !== 'down' &&
      !excludedInterface.test(name) && isPrivateIpv4(item.ip4)
  })
  eligible.sort((a, b) => {
    const score = (item: NetworkInterface) => (item.default ? 100 : 0) +
      (/wireless|wifi/i.test(item.type) || /^(wlan|wifi)/i.test(item.iface) ? 20 : 0) +
      (/wired|ethernet/i.test(item.type) || /^(eth|en)/i.test(item.iface) ? 10 : 0)
    return score(b) - score(a)
  })
  return eligible[0]?.ip4 ?? null
}

export async function detectedLanIpv4() {
  try {
    const interfaces = await si.networkInterfaces()
    return chooseLanIpv4(interfaces)
  } catch {
    return null
  }
}
