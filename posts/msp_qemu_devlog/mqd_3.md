---
Staging
Title: MSPM0 QEMU Devlog - 3
Date: Dec 18,2026
Tags: Embedded Development
Abstract:
Day 3 of working on emulating MSPM0L2228 on QEMU cuz I'm bored and eCTF QoL
---

# Day-3

Spent the day getting UART up. TI's UART IP has a ton of functionality I
couldn't care less about so I took some liberty in not implementing all the
weird modes (which I dont think matters either way). Took the same route as
the TRNG impl and looked at all the other UART implementations to figure out
the API for it. Had an LLM write the boilerplate for register addressing, I
could prolly make a tool to do that by scraping the TI MSPM SDK but can't
really be bothered. The current state struct looks like this.

```diff
+#ifndef HW_CHAR_MSPM0L2228_UART_H
+#define HW_CHAR_MSPM0L2228_UART_H
+
+#include "hw/core/sysbus.h"
+#include "chardev/char-fe.h"
+#include "qemu/fifo8.h"
+#include "qom/object.h"
+
+#define TYPE_MSPM0L2228_UART "mspm0l2228-uart"
+OBJECT_DECLARE_SIMPLE_TYPE(MSPM0L2228UartState, MSPM0L2228_UART)
+
+#define MSPM0L2228_UART_MMIO_SIZE   0x1F00
+#define MSPM0L2228_UART_FIFO_DEPTH  4
+
+#define UART_PWREN_KEY              0x26
...Annoying constants
+#define UART_GFCTL_MASK             0xF3Fu
+
+#define UART_CTL0_RESET             0x00000038u
+
+struct MSPM0L2228UartState {
+    SysBusDevice parent_obj;
+
+    MemoryRegion mmio;
+    CharFrontend chr;
+    // Unfortunate xD
+    Fifo8 rx_fifo;
+
+    bool pwren;
+    bool reset_stky;
+
+    uint32_t ctl0;
+    uint32_t lcrh;
+    uint32_t ifls;
+    uint32_t ibrd;
+    uint32_t fbrd;
+    uint32_t clkdiv;
+    uint32_t clksel;
+    uint32_t clkcfg;
+    uint32_t pdbgctl;
+    uint32_t gfctl;
+    uint32_t amask;
+    uint32_t addr;
+    uint32_t clkdiv2;
+};
+
+#endif
```

I had to work with `qemu/fifo8` for the UART FIFO and manually handle the FIFO
DEPTH stuff, which was a bit tedious but not too bad. Also funny thing it
turns out they renamed the functionality to expose UART to the host from
`CharBackend` to `CharFrontend` which honestly makes a lot of sense.

I also had to make unimplemented devices for GPIOs and IOMUX because of
rewrite to the HAL tying peripherals to pins. With that I could do a basic
UART echo run completely on QEMU with picocom.

```rust
#![no_std]
#![no_main]

use panic_halt as _; // you can put a breakpoint on `rust_begin_unwind` to catch panics
use cortex_m_rt::entry;
use core::arch::asm;
use mspm0l2228_hal::{
    dma, gpio, pac,
    iomux,
    uart::{self, UartWrite, UartRead}
};

#[entry]
fn main() -> ! {
    let p = pac::Peripherals::take().unwrap();
    gpio::init(p.gpioa, p.gpiob, p.gpioc);
    let dma = dma::Dma::new(p.dma);
    let chans = dma.chans();

    let iomux = iomux::Iomux::new(p.iomux);
    let bundle_a = GpioaPinBundle::new();

    let uart = uart::Uart0::new(
        p.uart0,
        &iomux,
        chans.chan2,
        115200,
        bundle_a.pa11,
        bundle_a.pa10,
    );

    loop {
        let x: u8 = uart.read_byte_blocking();
        uart.write_byte(x);
    }
}
```

```bash
./qemu-system-arm -M lp_mspm0l2228                \
                  -kernel test/firmware.elf       \
                  -nographic                      \
                  -gdb tcp::1234                  \
                  -S                              \
                  -d int,guest_errors             \
                  -serial pty                     \
```

## Some closing thoughts for the day

Picocom is nice but I haven't quite gotten the hang of it yet - it also kinda
messes with my tmux prefix but it's an easy fix, I still need to implement
DMA for UART (well not really but it would be nice to have our 26' design
emulated). Other than that I think AES is the next big target.

AI has been really helpful in reg acess code-gen but I like writing most of
the code on my own purely for the joy of coding.

ALSO DANI FINALLY POSTED and Wonderstruck - Jane & The Boy.
