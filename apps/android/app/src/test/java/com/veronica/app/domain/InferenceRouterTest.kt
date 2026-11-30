package com.veronica.app.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The Android half of the routing guarantee. Mirrors
 * `packages/contracts/tests/routing.test.ts` — same inputs, same decisions.
 */
class InferenceRouterTest {

    private val base = RoutingInput(
        taskType = TaskType.SUMMARIZE,
        requestedMode = InferenceMode.PREFER_ON_DEVICE,
        onDeviceAvailable = true,
        online = true,
    )

    @Test
    fun `single turn text is eligible on device`() {
        assertTrue(InferenceRouter.localEligibility(base).eligible)
    }

    @Test
    fun `multi turn chat is not eligible on device`() {
        val result = InferenceRouter.localEligibility(base.copy(isMultiTurn = true))
        assertFalse(result.eligible)
        assertTrue(result.reason.contains("single-turn"))
    }

    @Test
    fun `pdf audio and video are cloud only but images are not`() {
        assertFalse(
            InferenceRouter.localEligibility(base.copy(attachmentKinds = listOf(AttachmentKind.PDF))).eligible,
        )
        assertFalse(
            InferenceRouter.localEligibility(base.copy(attachmentKinds = listOf(AttachmentKind.AUDIO))).eligible,
        )
        assertFalse(
            InferenceRouter.localEligibility(base.copy(attachmentKinds = listOf(AttachmentKind.VIDEO))).eligible,
        )
        assertTrue(
            InferenceRouter.localEligibility(
                base.copy(taskType = TaskType.VISION, attachmentKinds = listOf(AttachmentKind.IMAGE)),
            ).eligible,
        )
    }

    @Test
    fun `tool calling is refused locally with a reason`() {
        val result = InferenceRouter.localEligibility(base.copy(taskType = TaskType.TOOL_CALLING))
        assertFalse(result.eligible)
        assertTrue(result.reason.contains("tool", ignoreCase = true))
    }

    @Test
    fun `preferred on device runs on device when eligible`() {
        val decision = InferenceRouter.resolve(base) as RoutingDecision.Ok
        assertEquals(InferenceSource.ON_DEVICE, decision.plan.source)
        assertFalse(decision.plan.fellBack)
    }

    @Test
    fun `only on device refuses loudly instead of falling back`() {
        val decision = InferenceRouter.resolve(
            base.copy(requestedMode = InferenceMode.ONLY_ON_DEVICE, onDeviceAvailable = false),
        ) as RoutingDecision.Refused
        assertEquals(InferenceErrorCode.ON_DEVICE_UNAVAILABLE, decision.code)
    }

    @Test
    fun `only on device refuses cloud only work rather than sending it away`() {
        val decision = InferenceRouter.resolve(
            base.copy(requestedMode = InferenceMode.ONLY_ON_DEVICE, taskType = TaskType.RESEARCH),
        ) as RoutingDecision.Refused
        assertEquals(InferenceErrorCode.TASK_REQUIRES_CLOUD, decision.code)
    }

    @Test
    fun `prefer on device falls back to cloud and says why`() {
        val decision = InferenceRouter.resolve(base.copy(onDeviceAvailable = false)) as RoutingDecision.Ok
        assertEquals(InferenceSource.CLOUD, decision.plan.source)
        assertTrue(decision.plan.fellBack)
        assertTrue(decision.plan.reason.contains("not available"))
    }

    @Test
    fun `offline with no local option is a hard failure`() {
        val decision = InferenceRouter.resolve(
            base.copy(onDeviceAvailable = false, online = false),
        ) as RoutingDecision.Refused
        assertEquals(InferenceErrorCode.OFFLINE_CLOUD_UNAVAILABLE, decision.code)
    }

    @Test
    fun `offline prefer cloud rescues to on device when possible`() {
        val decision = InferenceRouter.resolve(
            base.copy(requestedMode = InferenceMode.PREFER_IN_CLOUD, online = false),
        ) as RoutingDecision.Ok
        assertEquals(InferenceSource.ON_DEVICE, decision.plan.source)
        assertTrue(decision.plan.fellBack)
    }

    @Test
    fun `only in cloud fails offline`() {
        val decision = InferenceRouter.resolve(
            base.copy(requestedMode = InferenceMode.ONLY_IN_CLOUD, online = false),
        )
        assertTrue(decision is RoutingDecision.Refused)
    }

    @Test
    fun `only on device never routes to cloud for any task`() {
        for (task in TaskType.entries) {
            for (available in listOf(true, false)) {
                val decision = InferenceRouter.resolve(
                    base.copy(taskType = task, requestedMode = InferenceMode.ONLY_ON_DEVICE, onDeviceAvailable = available),
                )
                if (decision is RoutingDecision.Ok) {
                    assertEquals(InferenceSource.ON_DEVICE, decision.plan.source)
                } else {
                    assertTrue(decision is RoutingDecision.Refused)
                }
            }
        }
    }

    @Test
    fun `task type inference matches the web heuristics`() {
        assertEquals(TaskType.SUMMARIZE, InferenceRouter.inferTaskType("Summarise this thread for me"))
        assertEquals(TaskType.CLASSIFY, InferenceRouter.inferTaskType("Classify the sentiment of this review"))
        assertEquals(TaskType.EXTRACT_TASKS, InferenceRouter.inferTaskType("Extract the action items from these notes"))
        assertEquals(TaskType.REWRITE, InferenceRouter.inferTaskType("Rewrite this paragraph more formally"))
        assertEquals(TaskType.RESEARCH, InferenceRouter.inferTaskType("Research the latest on post-quantum TLS"))
        assertEquals(TaskType.DOCUMENT_ANALYSIS, InferenceRouter.inferTaskType("Analyse this pdf contract"))
        assertEquals(TaskType.CHAT, InferenceRouter.inferTaskType("Hey, how are you?"))
    }
}
