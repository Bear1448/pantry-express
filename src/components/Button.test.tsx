import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button } from './Button'

describe('Button', () => {
  it('defaults to the primary variant', () => {
    render(<Button>Sign in</Button>)
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveClass('bg-basil')
  })

  it('renders the secondary variant with an ink border', () => {
    render(<Button variant="secondary">Sign out</Button>)
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveClass('border-ink')
  })

  it('renders the pill variant fully rounded', () => {
    render(<Button variant="pill">Suggest</Button>)
    expect(screen.getByRole('button', { name: 'Suggest' })).toHaveClass('rounded-full', 'bg-saffron')
  })

  it('renders the danger variant with a tomato border', () => {
    render(<Button variant="danger">Delete recipe</Button>)
    expect(screen.getByRole('button', { name: 'Delete recipe' })).toHaveClass('border-tomato', 'text-tomato')
  })
})
