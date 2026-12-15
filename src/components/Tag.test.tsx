import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Tag } from './Tag'

describe('Tag', () => {
  it('shows SET MEAL for the set-meal variant', () => {
    render(<Tag variant="set-meal" />)
    expect(screen.getByText('SET MEAL')).toHaveClass('bg-basil-tint')
  })

  it('shows TRY-IT for the try-it variant', () => {
    render(<Tag variant="try-it" />)
    expect(screen.getByText('TRY-IT')).toHaveClass('bg-saffron-tint')
  })

  it('shows AI DRAFT for the ai-draft variant', () => {
    render(<Tag variant="ai-draft" />)
    expect(screen.getByText('AI DRAFT')).toBeInTheDocument()
  })
})
