import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Settings } from './Settings'

const { signInWithPasswordMock, updateUserMock, getSessionMock } = vi.hoisted(() => ({
  signInWithPasswordMock: vi.fn(),
  updateUserMock: vi.fn(),
  getSessionMock: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signOut: vi.fn(),
      getSession: getSessionMock,
      signInWithPassword: signInWithPasswordMock,
      updateUser: updateUserMock,
    },
  },
}))

const { meMock, loadMyCardMock, loadHouseholdCardsMock, markCardUsedMock, loadMembersMock, loadPreferencesMock, saveMyPreferencesMock } =
  vi.hoisted(() => ({
    meMock: vi.fn(),
    loadMyCardMock: vi.fn(),
    loadHouseholdCardsMock: vi.fn(),
    markCardUsedMock: vi.fn(),
    loadMembersMock: vi.fn(),
    loadPreferencesMock: vi.fn(),
    saveMyPreferencesMock: vi.fn(),
  }))

vi.mock('../lib/me', () => ({
  useMe: meMock,
}))
vi.mock('../lib/data/hiddenCard', () => ({
  loadMyCard: loadMyCardMock,
  loadHouseholdCards: loadHouseholdCardsMock,
  markCardUsed: markCardUsedMock,
}))
vi.mock('../lib/data/members', () => ({
  loadMembers: loadMembersMock,
}))
vi.mock('../lib/data/preferences', () => ({
  loadPreferences: loadPreferencesMock,
  saveMyPreferences: saveMyPreferencesMock,
}))

function renderSettings() {
  return render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  meMock.mockReset()
  loadMyCardMock.mockReset()
  loadHouseholdCardsMock.mockReset()
  markCardUsedMock.mockReset()
  loadMembersMock.mockReset()
  loadPreferencesMock.mockReset()
  saveMyPreferencesMock.mockReset()
  loadMyCardMock.mockResolvedValue(null)
  loadHouseholdCardsMock.mockResolvedValue([])
  loadMembersMock.mockResolvedValue([])
  loadPreferencesMock.mockResolvedValue([])
  signInWithPasswordMock.mockReset()
  updateUserMock.mockReset()
  getSessionMock.mockReset()
  getSessionMock.mockResolvedValue({ data: { session: { user: { email: 'you+riley@example.test' } } } })
})

describe('Settings', () => {
  it('hides the Cards section when the member has no card and none are out in the house', async () => {
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    renderSettings()
    await waitFor(() => expect(loadMyCardMock).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'Cards' })).not.toBeInTheDocument()
  })

  it('shows the holder their own card', async () => {
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    loadMyCardMock.mockResolvedValue({ found_at: '2026-12-18T00:00:00Z', used_at: null })
    renderSettings()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Cards' })).toBeInTheDocument())
    expect(screen.getByText(/Found by Riley/)).toBeInTheDocument()
    expect(screen.queryByText(/USED/)).not.toBeInTheDocument()
  })

  it('shows the used stamp once the card is used', async () => {
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    loadMyCardMock.mockResolvedValue({ found_at: '2026-12-18T00:00:00Z', used_at: '2026-12-19T00:00:00Z' })
    renderSettings()
    await waitFor(() => expect(screen.getByText(/USED/)).toBeInTheDocument())
  })

  it('lets an admin see who holds the card and mark it used', async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'admin1', householdId: 'h1', displayName: 'Morgan', role: 'admin', color: '#1E6B47' },
    })
    loadHouseholdCardsMock.mockResolvedValue([{ found_by: 'm1', found_at: '2026-12-18T00:00:00Z', used_at: null, used_by: null }])
    loadMembersMock.mockResolvedValue([
      { id: 'm1', display_name: 'Riley', color: '#2F7D4F', role: 'cook', tries_cooking: false },
    ])
    markCardUsedMock.mockResolvedValue({ found_by: 'm1', found_at: '2026-12-18T00:00:00Z', used_at: '2026-12-19T00:00:00Z', used_by: 'admin1' })
    renderSettings()
    await waitFor(() => expect(screen.getByText('Cards in the house')).toBeInTheDocument())
    expect(screen.getByText('Riley')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mark used' }))

    expect(markCardUsedMock).toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText(/USED/)).toBeInTheDocument())
  })

  it('keeps an admin-and-finder\'s own ticket in sync after marking it used', async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Sam', role: 'admin', color: '#1E6B47' },
    })
    loadMyCardMock.mockResolvedValue({ found_at: '2026-12-18T00:00:00Z', used_at: null })
    loadHouseholdCardsMock.mockResolvedValue([{ found_by: 'm1', found_at: '2026-12-18T00:00:00Z', used_at: null, used_by: null }])
    loadMembersMock.mockResolvedValue([
      { id: 'm1', display_name: 'Sam', color: '#1E6B47', role: 'admin', tries_cooking: false },
    ])
    markCardUsedMock.mockResolvedValue({ found_by: 'm1', found_at: '2026-12-18T00:00:00Z', used_at: '2026-12-19T00:00:00Z', used_by: 'm1' })
    renderSettings()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mark used' })).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Mark used' }))

    await waitFor(() => expect(screen.getAllByText(/USED/)).toHaveLength(2))
  })

  it("loads and saves this member's likes and dislikes", async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    loadPreferencesMock.mockResolvedValue([{ id: 'p1', member_id: 'm1', likes: 'tacos', dislikes: '' }])
    saveMyPreferencesMock.mockResolvedValue({ id: 'p1', member_id: 'm1', likes: 'tacos, pizza', dislikes: '' })
    renderSettings()
    const likes = await screen.findByLabelText('What you like')
    await waitFor(() => expect(likes).toHaveValue('tacos'))
    await user.clear(likes)
    await user.type(likes, 'tacos, pizza')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saveMyPreferencesMock).toHaveBeenCalledWith('h1', 'm1', { likes: 'tacos, pizza', dislikes: '' }))
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
  })

  it('changes the PIN once the current one checks out', async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    signInWithPasswordMock.mockResolvedValue({ error: null })
    updateUserMock.mockResolvedValue({ error: null })
    renderSettings()

    await user.type(await screen.findByLabelText('Current PIN'), '482913')
    await user.type(screen.getByLabelText('New PIN'), '123456')
    await user.type(screen.getByLabelText('New PIN again'), '123456')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))

    await waitFor(() =>
      expect(signInWithPasswordMock).toHaveBeenCalledWith({
        email: 'you+riley@example.test',
        password: 'pin:482913:test-suffix',
      }),
    )
    expect(updateUserMock).toHaveBeenCalledWith({ password: 'pin:123456:test-suffix' })
    expect(await screen.findByRole('button', { name: 'Changed' })).toBeInTheDocument()
  })

  it("won't change the PIN if the two new ones don't match", async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    renderSettings()

    await user.type(await screen.findByLabelText('Current PIN'), '482913')
    await user.type(screen.getByLabelText('New PIN'), '123456')
    await user.type(screen.getByLabelText('New PIN again'), '654321')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))

    expect(await screen.findByText("New PINs don't match.")).toBeInTheDocument()
    expect(signInWithPasswordMock).not.toHaveBeenCalled()
  })

  it('requires an admin to pick a 6-digit PIN', async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'admin1', householdId: 'h1', displayName: 'Morgan', role: 'admin', color: '#1E6B47' },
    })
    renderSettings()

    await user.type(await screen.findByLabelText('Current PIN'), '482913')
    await user.type(screen.getByLabelText('New PIN'), '1234')
    await user.type(screen.getByLabelText('New PIN again'), '1234')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))

    expect(await screen.findByText('Admins must use a 6-digit PIN.')).toBeInTheDocument()
    expect(signInWithPasswordMock).not.toHaveBeenCalled()
  })

  it('shows a friendly error when the current PIN is wrong', async () => {
    const user = userEvent.setup()
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'cook', color: '#2F7D4F' },
    })
    signInWithPasswordMock.mockResolvedValue({ error: { status: 400 } })
    renderSettings()

    await user.type(await screen.findByLabelText('Current PIN'), '000000')
    await user.type(screen.getByLabelText('New PIN'), '123456')
    await user.type(screen.getByLabelText('New PIN again'), '123456')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))

    expect(await screen.findByText("That PIN didn't work. Try again.")).toBeInTheDocument()
    expect(updateUserMock).not.toHaveBeenCalled()
  })

  it('does not load household cards for a non-admin', async () => {
    meMock.mockReturnValue({
      status: 'signed-in',
      me: { memberId: 'm1', householdId: 'h1', displayName: 'Riley', role: 'helper', color: '#2F7D4F' },
    })
    renderSettings()
    await waitFor(() => expect(loadMyCardMock).toHaveBeenCalled())
    expect(loadHouseholdCardsMock).not.toHaveBeenCalled()
    expect(loadMembersMock).not.toHaveBeenCalled()
  })
})
