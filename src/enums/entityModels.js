import IPhUser from '~icons/ph/user'
import IPhBuildings from '~icons/ph/buildings'
import IPhBank from '~icons/ph/bank'
import IPhUsersThree from '~icons/ph/users-three'
import IPhMapPin from '~icons/ph/map-pin'
import IPhArrowsLeftRight from '~icons/ph/arrows-left-right'
import IPhCoins from '~icons/ph/coins'
import IPhCircleDashed from '~icons/ph/circle-dashed'

// Colors are the Figma variables of the "Color Styles" collection (Datashare library), group
// `color`, light mode only. Each `token` is the variable's code syntax, `entity-<standard>-<family>`,
// so a design token and its code counterpart share one name.
const family = (standard, name, match, icon, color) => {
  return Object.freeze({ name, match, token: `entity-${standard}-${name}`, icon, color })
}

// A schema belongs to a family when it descends from `ancestor`, or, for `edge`, when it links
// two entities. `null` matches any schema.
const descendsFrom = ancestor => Object.freeze({ ancestor })
const IS_EDGE = Object.freeze({ edge: true })

/**
 * Display data of every entity data standard the client knows, keyed by `entity.model`. Adding a
 * standard means adding an entry here; no component holds a color, an icon or a standard label.
 *
 * `families` is ordered: a schema belongs to the first family it matches. The last family matches
 * anything and catches every other schema of that standard.
 */
export const ENTITY_MODELS = Object.freeze({
  ftm: Object.freeze({
    label: 'FollowTheMoney',
    // Company also descends from Asset and Organization, and PublicBody from Organization, so
    // the narrower families come first.
    families: Object.freeze([
      family('ftm', 'person', descendsFrom('Person'), IPhUser, '#7c3aed'),
      family('ftm', 'company', descendsFrom('Company'), IPhBuildings, '#1d63d6'),
      family('ftm', 'public-body', descendsFrom('PublicBody'), IPhBank, '#a16207'),
      family('ftm', 'organization', descendsFrom('Organization'), IPhUsersThree, '#0f7c74'),
      family('ftm', 'address', descendsFrom('Address'), IPhMapPin, '#4d7c0f'),
      // Not the Interval ancestor: Passport, Sanction or Event are intervals without being links.
      family('ftm', 'relationship', IS_EDGE, IPhArrowsLeftRight, '#334155'),
      family('ftm', 'asset', descendsFrom('Asset'), IPhCoins, '#c2410c'),
      family('ftm', 'other', null, IPhCircleDashed, '#5b6577')
    ])
  })
})

/**
 * The family of an entity whose standard is missing from ENTITY_MODELS. Not in Figma yet: it
 * borrows the color of `entity-ftm-other` until the design defines `entity-other`.
 */
export const ENTITY_OTHER_FAMILY = Object.freeze({
  name: 'other',
  match: null,
  token: 'entity-other',
  icon: IPhCircleDashed,
  color: '#5b6577'
})
