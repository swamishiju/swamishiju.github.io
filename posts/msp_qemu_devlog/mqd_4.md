---
Staging
Title: MSPM0 QEMU Devlog - 4
Date: Dec 20,2026
Tags: Embedded Development
Abstract:
Day 4 of working on emulating MSPM0L2228 on QEMU cuz I'm bored and eCTF QoL
---

# Day-4

Took 2 days and it's a bit of a mess but now we have asynchronous memory to
memory DMA transfer. The current DMA struct has 7 states for each channels and
each channel hold's a record of the current work.

```diff
+typedef struct MSPM0L2228DmaBh {
+    unsigned ch;
+    unsigned width;
+    int src_step;
+    int dst_step;
+    bool active;
+
+    QEMUBH *bh;
+} MSPM0L2228DmaBh;
+
+typedef struct {
+    uint32_t ctl;
+    uint32_t sa;
+    uint32_t da;
+    uint16_t sz;
+    uint32_t tctl;
+
+    MSPM0L2228DmaBh bh;
+} MSPM0L2228DmaChan;
+
+struct MSPM0L2228DmaState {
+    SysBusDevice parent_obj;
+
+    MemoryRegion mmio;
+    qemu_irq irq;
+
+    uint32_t ris;
+    uint32_t cpu_imask;
+    uint32_t gen_imask;
+    uint32_t pdbgctl;
+    uint32_t dmaprio;
+    uint32_t fsub0;
+    uint32_t fsub1;
+    uint32_t fpub1;
+
+    MSPM0L2228DmaChan chan[MSPM0L2228_DMA_NUM_CHAN];
+};
```

Each channel only allows for one work to be run at a time. On DMA request we
schedule 64 width transfer on the callback which then in turn schedules another
callback until the transfer size is complete by updating the `MSPM0L2228DmaBh`
struct.

```c
static void mspm0l2228_dma_bh(void *opaque) {
    MSPM0L2228DmaBh *work = opaque;
    MSPM0L2228DmaState *s = container_of(work, MSPM0L2228DmaState,
                                         chan[work->ch].bh);
    unsigned ch = work->ch;
    MSPM0L2228DmaChan *c = &s->chan[ch];
    unsigned count = DMA_MAX_BATCH;
    if (!work->active) { return; }

    while (c->sz && count--) {
        if (!mspm0l2228_dma_copy_one(s, ch, work->width,
                                     work->src_step, work->dst_step)) {
            work->active = false;
            return;
        }
    }
    if (!c->sz) {
        work->active = false;
        mspm0l2228_dma_complete(s, ch);
        return;
    }
    qemu_bh_schedule(work->bh);
}
```

The asynchronicity is achieved using QEMU's main-loop AIO and "Bottom Half"
API. The BH is used to create defer execution and not end up in nested callback
hell. Each channel's work contains an instance of BH for multiple asynchronous
channels working at once.

```diff
+    for (unsigned i = 0; i < MSPM0L2228_DMA_NUM_CHAN; i++) {
+        MSPM0L2228DmaChan *c = &s->chan[i];
+        c->bh.ch = i;
+        c->bh.active = false;
+        c->bh.bh = aio_bh_new(qemu_get_current_aio_context(),
+                              mspm0l2228_dma_bh,
+                              &c->bh);
+    }
```

I've done basic tests running `DMA0` and `DMA1` at the same time, I don't have
a board with me right now but I do need to check running it against the
hardware to make sure my rust is not wrong. Which also reminds me I have to
make a proper test suite which can work as HAL examples which is nice.

```rust
#![no_std]
#![no_main]

use panic_halt as _; // you can put a breakpoint on `rust_begin_unwind` to catch panics
use cortex_m_rt::entry;
use mspm0l2228_hal::{ dma, pac, };

#[entry]
fn main() -> ! {
    let p = pac::Peripherals::take().unwrap();
    let dma = dma::Dma::new(p.dma);
    let chans = dma.chans();
    let mut test1: [u8; 1024] = [0; 1024];
    let mut test2: [u8; 1024] = [0; 1024];
    let mut test3: [u8; 1024] = [0; 1024];

    dma.dma_init(&chans.chan0, &dma::dma_config::DmaConfig{
        src_increment: dma::dma_config::Increment::Increment,
        dst_increment: dma::dma_config::Increment::Increment,
        src_width: dma::dma_config::Width::Byte,
        dst_width:  dma::dma_config::Width::Byte,
        trigger_map: dma::dma_config::DmaTrigger::Generic
    });

    dma.dma_init(&chans.chan1, &dma::dma_config::DmaConfig{
        src_increment: dma::dma_config::Increment::Increment,
        dst_increment: dma::dma_config::Increment::Decrement,
        src_width: dma::dma_config::Width::Byte,
        dst_width:  dma::dma_config::Width::Byte,
        trigger_map: dma::dma_config::DmaTrigger::Generic
    });

    for i in 0..1024 {
        test1[i] = i as u8;
    }

    dma.dma_set(
        &chans.chan0,
        test1.as_mut_ptr().addr() as u32,
        test2.as_mut_ptr().addr() as u32,
        1024
    );
    dma.dma_set(
        &chans.chan1,
        test1.as_mut_ptr().addr() as u32,
        unsafe{test3.as_mut_ptr().add(1023).addr()} as u32,
        1024
    );

    dma.enable(&chans.chan0);
    dma.enable(&chans.chan1);
    dma.start(&chans.chan0);
    dma.start(&chans.chan1);
    dma.dma_wait(&chans.chan0);
    dma.dma_wait(&chans.chan1);

    for i in 0..1024 {
        if test3[i] != test1[1023 - i] { panic!() }
        if test2[i] != test1[i] { panic!() }
    }

    loop { }
}
```

## Some closing thoughts for the day
Code is something of a disgusting mess, I should prolly use some enums for the
register stuff. There's also a lot of helper functions idk what to do about
that. I still don't have peripheral triggered DMA for UART and AES. I guess
AESADV next then peripheral triggering?

Also `container_of` is some hilarious pointer magic, going up containers using
some top tier macro belting is soo peak o7 

```c
    MSPM0L2228DmaState *s = container_of(work, MSPM0L2228DmaState, chan[work->ch].bh);
```

Idk fruits and custard is nice, Mystery of Love - Sufjan Stevens.
