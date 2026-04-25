import test from "node:test"
import assert from "node:assert/strict"
import {
  buildFeedbackOpenedEventProperties,
  buildFeedbackSubmittedEventProperties,
  FEEDBACK_OPENED_EVENT,
  FEEDBACK_SUBMITTED_EVENT,
} from "../lib/analytics/feedback-events.mjs"

test("feedback analytics event names stay stable", () => {
  assert.equal(FEEDBACK_OPENED_EVENT, "feedback_opened")
  assert.equal(FEEDBACK_SUBMITTED_EVENT, "feedback_submitted")
})

test("buildFeedbackOpenedEventProperties normalizes route and safe context", () => {
  const props = buildFeedbackOpenedEventProperties({
    pathname: "messages?item=abc#x",
    search: "site=acme-memorial",
    siteSlug: " Acme Memorial! ",
    context: "Header Menu",
  })

  assert.deepEqual(props, {
    context: "header_menu",
    route: "/messages",
    route_search: "?site=acme-memorial",
    site_slug: "acmememorial",
  })
})

test("buildFeedbackSubmittedEventProperties includes type and auth boolean", () => {
  const props = buildFeedbackSubmittedEventProperties({
    pathname: "/timeline",
    feedbackType: "bug",
    isAuthenticated: true,
  })

  assert.equal(props.route, "/timeline")
  assert.equal(props.feedback_type, "bug")
  assert.equal(props.is_authenticated, true)
  assert.equal("message" in props, false)
})

test("buildFeedbackSubmittedEventProperties drops invalid type values", () => {
  const props = buildFeedbackSubmittedEventProperties({
    pathname: "/",
    feedbackType: /** @type {any} */ ("sensitive-freeform"),
    isAuthenticated: false,
  })

  assert.equal(props.route, "/")
  assert.equal(props.is_authenticated, false)
  assert.equal("feedback_type" in props, false)
})
