import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'

describe('Avatar', () => {
  it('shows the first letter of the name, uppercased', () => {
    render(<Avatar name="riley" color="#1E6B47" />)
    expect(screen.getByText('R')).toBeInTheDocument()
  })

  it('applies the member color as the background', () => {
    render(<Avatar name="Sam" color="#3A72C4" />)
    expect(screen.getByText('S')).toHaveStyle({ backgroundColor: '#3A72C4' })
  })
})
