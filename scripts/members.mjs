// Admin script for the family roster. Run with the secret key loaded:
//   node --env-file=.env.local scripts/members.mjs <command> ...
// See docs/RUNBOOK.md for the full command list.
import {
  contrastWithWhite,
  isValidHexColor,
  isValidPin,
  loginEmail,
  loginSlug,
  paletteColor,
  pinToPassword,
  requiredEnv,
  serviceClient,
} from './lib.mjs'

const ROLES = ['admin', 'cook', 'helper']
const CARD_KINDS = ['pantry_item', 'recipe', 'plan_entry']

function usageError(message) {
  console.error(message)
  console.error('\nCommands:')
  console.error('  init "<household name>"')
  console.error('  add <Name> <PIN> --role <admin|cook|helper> [--display "<Display name>"] [--color "#hex"]')
  console.error('    (no --color: picks the next unused color from a small palette)')
  console.error('  list')
  console.error('  reset-pin <Name> <NewPIN>')
  console.error('  set-role <Name> <admin|cook|helper>')
  console.error('  hide-card <pantry_item|recipe|plan_entry> "<item name, recipe title, or YYYY-MM-DD>"')
  console.error('    (clears any earlier find/use and prints only "Hidden." -- never the spot you typed)')
  process.exitCode = 1
}

function checkPin(pin, role) {
  if (!isValidPin(pin)) {
    usageError('PIN must be 4 to 6 digits.')
  }
  if (role === 'admin' && pin.length !== 6) {
    usageError('Admins must use a 6-digit PIN.')
  }
}

function parseFlags(args) {
  const positional = []
  const flags = {}
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg.startsWith('--')) {
      const name = arg.slice(2)
      const value = args[i + 1]
      flags[name] = value
      i++
    } else {
      positional.push(arg)
    }
  }
  return { positional, flags }
}

async function getTheHousehold(supabase) {
  const { data, error } = await supabase.from('households').select('id, name').limit(2)
  if (error) throw error
  if (data.length === 0) {
    usageError('No household yet. Run "init" first.')
  }
  if (data.length > 1) {
    throw new Error('More than one household exists; this script only supports one.')
  }
  return data[0]
}

async function cmdInit(args) {
  const [name] = args
  if (!name) usageError('Usage: init "<household name>"')
  const supabase = serviceClient()
  const { data: existing, error: existingError } = await supabase.from('households').select('id, name')
  if (existingError) throw existingError
  if (existing.length > 0) {
    usageError(`A household already exists: "${existing[0].name}". Run "list" to see its members.`)
  }
  const { data, error } = await supabase.from('households').insert({ name }).select('id').single()
  if (error) throw error
  console.log(`Created household "${name}" (${data.id}).`)
}

async function cmdAdd(args) {
  const { positional, flags } = parseFlags(args)
  const [name, pin] = positional
  const role = flags.role
  if (!name || !pin || !role) {
    usageError('Usage: add <Name> <PIN> --role <admin|cook|helper> [--display "<Display name>"] [--color "#hex"]')
  }
  if (!ROLES.includes(role)) {
    usageError(`Role must be one of: ${ROLES.join(', ')}.`)
  }
  checkPin(pin, role)
  if (flags.color) {
    if (!isValidHexColor(flags.color)) {
      usageError('--color must be a hex color like #2F7D4F.')
    }
    if (contrastWithWhite(flags.color) < 4.5) {
      usageError(`--color ${flags.color} is too pale: white text on it would fail 4.5:1 contrast. Pick a darker color.`)
    }
  }

  const loginEmailBase = requiredEnv('VITE_LOGIN_EMAIL')
  const pinSuffix = requiredEnv('VITE_PIN_SUFFIX')
  const slug = loginSlug(name)
  const displayName = flags.display ?? name

  const supabase = serviceClient()
  const household = await getTheHousehold(supabase)

  const { data: existingMembers, error: existingError } = await supabase
    .from('members')
    .select('login_slug, sort_order')
    .eq('household_id', household.id)
  if (existingError) throw existingError
  if (existingMembers.some((m) => m.login_slug === slug)) {
    usageError(`A member named "${name}" already exists in this household.`)
  }
  const nextSortOrder = existingMembers.reduce((max, m) => Math.max(max, m.sort_order), -1) + 1
  const color = flags.color ?? paletteColor(nextSortOrder)

  const email = loginEmail(slug, loginEmailBase)
  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email,
    password: pinToPassword(pin, pinSuffix),
    email_confirm: true,
  })
  if (authError) throw authError

  const { error: memberError } = await supabase.from('members').insert({
    household_id: household.id,
    user_id: authUser.user.id,
    display_name: displayName,
    login_slug: slug,
    role,
    color,
    sort_order: nextSortOrder,
  })
  if (memberError) {
    // the member row failed, so don't leave a dangling auth user behind — a rerun
    // of this same command should be able to try again cleanly
    await supabase.auth.admin.deleteUser(authUser.user.id)
    throw memberError
  }

  console.log(`Added ${displayName} (login "${slug}", role ${role}).`)
}

async function cmdList() {
  const supabase = serviceClient()
  const household = await getTheHousehold(supabase)
  const { data, error } = await supabase
    .from('members')
    .select('display_name, login_slug, role, color, sort_order')
    .eq('household_id', household.id)
    .order('sort_order')
  if (error) throw error
  console.log(`Household: ${household.name}`)
  for (const m of data) {
    console.log(`  ${m.sort_order}  ${m.display_name.padEnd(16)} ${m.login_slug.padEnd(12)} ${m.role.padEnd(7)} ${m.color}`)
  }
}

async function cmdResetPin(args) {
  const [name, newPin] = args
  if (!name || !newPin) usageError('Usage: reset-pin <Name> <NewPIN>')

  const pinSuffix = requiredEnv('VITE_PIN_SUFFIX')
  const slug = loginSlug(name)
  const supabase = serviceClient()
  const household = await getTheHousehold(supabase)

  const { data: member, error } = await supabase
    .from('members')
    .select('user_id, role, display_name')
    .eq('household_id', household.id)
    .eq('login_slug', slug)
    .maybeSingle()
  if (error) throw error
  if (!member) usageError(`No member named "${name}" in this household.`)
  if (!member.user_id) usageError(`${member.display_name} has no sign-in account to reset.`)

  checkPin(newPin, member.role)

  const { error: updateError } = await supabase.auth.admin.updateUserById(member.user_id, {
    password: pinToPassword(newPin, pinSuffix),
  })
  if (updateError) throw updateError
  console.log(`Reset the PIN for ${member.display_name}.`)
}

async function cmdSetRole(args) {
  const [name, role] = args
  if (!name || !role) usageError('Usage: set-role <Name> <admin|cook|helper>')
  if (!ROLES.includes(role)) {
    usageError(`Role must be one of: ${ROLES.join(', ')}.`)
  }

  const slug = loginSlug(name)
  const supabase = serviceClient()
  const household = await getTheHousehold(supabase)

  const { data: member, error } = await supabase
    .from('members')
    .select('id, display_name')
    .eq('household_id', household.id)
    .eq('login_slug', slug)
    .maybeSingle()
  if (error) throw error
  if (!member) usageError(`No member named "${name}" in this household.`)

  const { error: updateError } = await supabase.from('members').update({ role }).eq('id', member.id)
  if (updateError) throw updateError
  console.log(`${member.display_name} is now ${role}.`)
}

// Finds the row a hide-card name points at. Never logs what it finds -- the caller only
// ever learns "Hidden." The name you type here is never stored in the repo.
async function findCardTarget(supabase, household, kind, name) {
  if (kind === 'pantry_item') {
    const { data, error } = await supabase.from('items').select('id').eq('household_id', household.id).ilike('name', name)
    if (error) throw error
    if (data.length === 0) usageError(`No item matches that name.`)
    if (data.length > 1) usageError(`More than one item matches that name.`)
    return data[0].id
  }
  if (kind === 'recipe') {
    const { data, error } = await supabase.from('recipes').select('id').eq('household_id', household.id).ilike('title', name)
    if (error) throw error
    if (data.length === 0) usageError(`No recipe matches that title.`)
    if (data.length > 1) usageError(`More than one recipe matches that title.`)
    return data[0].id
  }
  // plan_entry: the name is the night's date, e.g. "2026-12-20"
  const { data, error } = await supabase.from('plan_entries').select('id').eq('household_id', household.id).eq('date', name)
  if (error) throw error
  if (data.length === 0) usageError(`No planned night matches that date.`)
  if (data.length > 1) usageError(`More than one planned night matches that date.`)
  return data[0].id
}

async function cmdHideCard(args) {
  const [kind, name] = args
  if (!kind || !name) {
    usageError('Usage: hide-card <pantry_item|recipe|plan_entry> "<item name, recipe title, or YYYY-MM-DD>"')
  }
  if (!CARD_KINDS.includes(kind)) {
    usageError(`Kind must be one of: ${CARD_KINDS.join(', ')}.`)
  }

  const supabase = serviceClient()
  const household = await getTheHousehold(supabase)
  const targetId = await findCardTarget(supabase, household, kind, name)

  const { error } = await supabase.from('hidden_card').upsert(
    {
      household_id: household.id,
      target_kind: kind,
      target_id: targetId,
      found_by: null,
      found_at: null,
      used_at: null,
      used_by: null,
    },
    { onConflict: 'household_id' },
  )
  if (error) throw error
  console.log('Hidden.')
}

async function main() {
  const [command, ...args] = process.argv.slice(2)
  try {
    switch (command) {
      case 'init':
        return await cmdInit(args)
      case 'add':
        return await cmdAdd(args)
      case 'list':
        return await cmdList()
      case 'reset-pin':
        return await cmdResetPin(args)
      case 'set-role':
        return await cmdSetRole(args)
      case 'hide-card':
        return await cmdHideCard(args)
      default:
        return usageError(`Unknown command: ${command ?? '(none)'}`)
    }
  } catch (err) {
    console.error('Failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  }
}

main()
