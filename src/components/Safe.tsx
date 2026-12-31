import { Component, type ReactNode } from 'react'
import { reopen } from '../lib/update'
import { Notice } from './ui'

/**
 * Stops one broken part from taking the whole app down with it. A room that fails says so and offers to
 * try again. With `quiet`, for decoration, nothing takes its place.
 */
export class Safe extends Component<{ children: ReactNode; quiet?: boolean }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    if (!this.state.broken) return this.props.children
    if (this.props.quiet) return null
    return (
      <div className="room">
        <Notice
          title="This room didn’t open"
          action={
            <button type="button" className="btn yellow" onClick={() => void reopen()}>
              Try again
            </button>
          }
        >
          Make sure you’re online, then try again. Your games and progress are safe.
        </Notice>
      </div>
    )
  }
}
