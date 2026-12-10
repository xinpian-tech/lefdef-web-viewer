// SPDX-License-Identifier: MIT

export interface SampleFile {
  name: string;
  content: string;
}

export interface SampleSuite {
  id: string;
  name: string;
  description: string;
  tags: string[];
  files: SampleFile[];
}

// ============================================================================
// Suite 1: ALU Core (Tech LEF + Routed DEF)
// ============================================================================

const ALU_CORE_LEF = `VERSION 5.8 ;
BUSBITCHARS "[]" ;
DIVIDERCHAR "/" ;

UNITS
  DATABASE MICRONS 2000 ;
END UNITS

MANUFACTURINGGRID 0.005 ;

SITE core
  CLASS CORE ;
  SYMMETRY Y ;
  SIZE 0.400 BY 2.800 ;
END core

LAYER POLY
  TYPE MASTERSLICE ;
END POLY

LAYER CONT
  TYPE CUT ;
  SPACING 0.140 ;
END CONT

LAYER M1
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.400 ;
  OFFSET 0.200 ;
  WIDTH 0.140 ;
  MINWIDTH 0.140 ;
  AREA 0.060 ;
  SPACING 0.140 ;
END M1

LAYER VIA1
  TYPE CUT ;
  SPACING 0.160 ;
END VIA1

LAYER M2
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 0.400 ;
  OFFSET 0.200 ;
  WIDTH 0.160 ;
  MINWIDTH 0.160 ;
  AREA 0.080 ;
  SPACING 0.160 ;
END M2

LAYER VIA2
  TYPE CUT ;
  SPACING 0.160 ;
END VIA2

LAYER M3
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.800 ;
  OFFSET 0.400 ;
  WIDTH 0.200 ;
  MINWIDTH 0.200 ;
  AREA 0.120 ;
  SPACING 0.200 ;
END M3

LAYER VIA3
  TYPE CUT ;
  SPACING 0.200 ;
END VIA3

LAYER M4
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 0.800 ;
  OFFSET 0.400 ;
  WIDTH 0.240 ;
  MINWIDTH 0.240 ;
  AREA 0.160 ;
  SPACING 0.240 ;
END M4

VIA VIA12 DEFAULT
  LAYER M1 ;
    RECT -0.110 -0.070 0.110 0.070 ;
  LAYER VIA1 ;
    RECT -0.070 -0.070 0.070 0.070 ;
  LAYER M2 ;
    RECT -0.080 -0.110 0.080 0.110 ;
END VIA12

VIA VIA23 DEFAULT
  LAYER M2 ;
    RECT -0.120 -0.080 0.120 0.080 ;
  LAYER VIA2 ;
    RECT -0.080 -0.080 0.080 0.080 ;
  LAYER M3 ;
    RECT -0.100 -0.120 0.100 0.120 ;
END VIA23

VIA VIA34 DEFAULT
  LAYER M3 ;
    RECT -0.140 -0.100 0.140 0.100 ;
  LAYER VIA3 ;
    RECT -0.100 -0.100 0.100 0.100 ;
  LAYER M4 ;
    RECT -0.120 -0.140 0.120 0.140 ;
END VIA34

VIARULE VIA12_RULE GENERATE
  LAYER M1 ;
    ENCLOSURE 0.040 0.000 ;
  LAYER M2 ;
    ENCLOSURE 0.000 0.040 ;
  LAYER VIA1 ;
    RECT -0.070 -0.070 0.070 0.070 ;
    SPACING 0.300 BY 0.300 ;
END VIA12_RULE

VIARULE VIA23_RULE GENERATE
  LAYER M2 ;
    ENCLOSURE 0.040 0.000 ;
  LAYER M3 ;
    ENCLOSURE 0.000 0.040 ;
  LAYER VIA2 ;
    RECT -0.080 -0.080 0.080 0.080 ;
    SPACING 0.320 BY 0.320 ;
END VIA23_RULE

MACRO INVX1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN INVX1 0.000 0.000 ;
  SIZE 0.800 BY 2.800 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        POLYGON 0.120 0.600
                0.280 0.600
                0.280 1.400
                0.400 1.400
                0.400 1.600
                0.120 1.600 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.500 0.700 0.680 2.100 ;
    END
  END Y
  PIN VDD!
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.600 0.800 2.800 ;
    END
  END VDD!
  PIN VSS!
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 0.800 0.200 ;
    END
  END VSS!
  OBS
    LAYER POLY ;
      RECT 0.330 0.300 0.470 2.500 ;
    LAYER M1 ;
      RECT 0.120 2.200 0.680 2.450 ;
  END
END INVX1

MACRO NAND2X1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN NAND2X1 0.000 0.000 ;
  SIZE 1.200 BY 2.800 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.120 0.700 0.280 1.500 ;
    END
  END A
  PIN B
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.480 0.700 0.640 1.500 ;
    END
  END B
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        POLYGON 0.840 0.600
                1.080 0.600
                1.080 2.100
                0.840 2.100
                0.840 1.700
                0.760 1.700
                0.760 1.400
                0.840 1.400 ;
    END
  END Y
  PIN VDD!
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.600 1.200 2.800 ;
    END
  END VDD!
  PIN VSS!
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.200 0.200 ;
    END
  END VSS!
  OBS
    LAYER POLY ;
      RECT 0.310 0.300 0.430 2.500 ;
      RECT 0.690 0.300 0.810 2.500 ;
    LAYER M2 ;
      RECT 0.200 1.800 0.960 2.000 ;
  END
END NAND2X1

MACRO NOR2X1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN NOR2X1 0.000 0.000 ;
  SIZE 1.200 BY 2.800 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.140 0.800 0.300 1.800 ;
    END
  END A
  PIN B
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.480 0.800 0.640 1.800 ;
    END
  END B
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        POLYGON 0.860 0.650
                1.060 0.650
                1.060 2.150
                0.760 2.150
                0.760 1.950
                0.860 1.950 ;
    END
  END Y
  PIN VDD!
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.600 1.200 2.800 ;
    END
  END VDD!
  PIN VSS!
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.200 0.200 ;
    END
  END VSS!
  OBS
    LAYER POLY ;
      RECT 0.330 0.300 0.450 2.500 ;
      RECT 0.680 0.300 0.800 2.500 ;
  END
END NOR2X1

MACRO BUFX1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN BUFX1 0.000 0.000 ;
  SIZE 1.200 BY 2.800 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.140 0.700 0.320 1.900 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.860 0.700 1.060 2.100 ;
    END
  END Y
  PIN VDD!
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.600 1.200 2.800 ;
    END
  END VDD!
  PIN VSS!
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.200 0.200 ;
    END
  END VSS!
  OBS
    LAYER POLY ;
      RECT 0.380 0.300 0.500 2.500 ;
      RECT 0.720 0.300 0.840 2.500 ;
    LAYER M1 ;
      RECT 0.440 1.100 0.760 1.350 ;
  END
END BUFX1

MACRO DFFX1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN DFFX1 0.000 0.000 ;
  SIZE 3.600 BY 2.800 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN D
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.200 0.800 0.380 1.800 ;
    END
  END D
  PIN CLK
    DIRECTION INPUT ;
    USE CLOCK ;
    PORT
      LAYER M1 ;
        RECT 1.100 0.700 1.280 2.000 ;
    END
  END CLK
  PIN RST_N
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 2.000 0.800 2.180 1.900 ;
    END
  END RST_N
  PIN Q
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        POLYGON 3.100 0.700
                3.400 0.700
                3.400 2.100
                3.100 2.100
                3.100 1.700
                2.950 1.700
                2.950 1.400
                3.100 1.400 ;
    END
  END Q
  PIN VDD!
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.600 3.600 2.800 ;
    END
  END VDD!
  PIN VSS!
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 3.600 0.200 ;
    END
  END VSS!
  OBS
    LAYER POLY ;
      RECT 0.500 0.300 0.640 2.500 ;
      RECT 1.450 0.300 1.590 2.500 ;
      RECT 2.400 0.300 2.540 2.500 ;
    LAYER M2 ;
      RECT 0.650 1.600 2.800 1.800 ;
  END
END DFFX1

MACRO MUX2X1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN MUX2X1 0.000 0.000 ;
  SIZE 2.400 BY 2.800 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.160 0.700 0.340 1.600 ;
    END
  END A
  PIN B
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.720 0.700 0.900 1.600 ;
    END
  END B
  PIN S
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 1.320 0.700 1.500 1.900 ;
    END
  END S
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        POLYGON 1.960 0.650
                2.220 0.650
                2.220 2.150
                1.860 2.150
                1.860 1.900
                1.960 1.900 ;
    END
  END Y
  PIN VDD!
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.600 2.400 2.800 ;
    END
  END VDD!
  PIN VSS!
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 2.400 0.200 ;
    END
  END VSS!
  OBS
    LAYER POLY ;
      RECT 0.420 0.300 0.560 2.500 ;
      RECT 1.000 0.300 1.140 2.500 ;
      RECT 1.650 0.300 1.790 2.500 ;
  END
END MUX2X1

END LIBRARY
`;

const ALU_CORE_DEF = `VERSION 5.8 ;
DIVIDERCHAR "/" ;
BUSBITCHARS "[]" ;
DESIGN alu_core ;
UNITS DISTANCE MICRONS 2000 ;

DIEAREA ( 0 0 ) ( 120000 80000 ) ;

ROW ROW_0 core 10000 10000 N DO 125 BY 1 STEP 800 0 ;
ROW ROW_1 core 10000 15600 FS DO 125 BY 1 STEP 800 0 ;
ROW ROW_2 core 10000 21200 N DO 125 BY 1 STEP 800 0 ;
ROW ROW_3 core 10000 26800 FS DO 125 BY 1 STEP 800 0 ;
ROW ROW_4 core 10000 32400 N DO 125 BY 1 STEP 800 0 ;
ROW ROW_5 core 10000 38000 FS DO 125 BY 1 STEP 800 0 ;
ROW ROW_6 core 10000 43600 N DO 125 BY 1 STEP 800 0 ;
ROW ROW_7 core 10000 49200 FS DO 125 BY 1 STEP 800 0 ;
ROW ROW_8 core 10000 54800 N DO 125 BY 1 STEP 800 0 ;
ROW ROW_9 core 10000 60400 FS DO 125 BY 1 STEP 800 0 ;

TRACKS X 400 DO 150 STEP 800 LAYER M1 M3 ;
TRACKS Y 400 DO 100 STEP 800 LAYER M2 M4 ;

GCELLGRID X 0 DO 31 STEP 4000 ;
GCELLGRID Y 0 DO 21 STEP 4000 ;

VIAS 2 ;
- VIA12_DEF
  + RECT M1 ( -110 -70 ) ( 110 70 )
  + RECT VIA1 ( -70 -70 ) ( 70 70 )
  + RECT M2 ( -80 -110 ) ( 80 110 ) ;
- VIA23_DEF
  + RECT M2 ( -120 -80 ) ( 120 80 )
  + RECT VIA2 ( -80 -80 ) ( 80 80 )
  + RECT M3 ( -100 -120 ) ( 100 120 ) ;
END VIAS

COMPONENTS 24 ;
- u_inv_clk INVX1 + FIXED ( 12000 10000 ) N ;
- u_inv_rst INVX1 + FIXED ( 15200 10000 ) FN ;
- u_dff_a0 DFFX1 + PLACED ( 20000 10000 ) N ;
- u_dff_a1 DFFX1 + PLACED ( 20000 21200 ) N ;
- u_dff_a2 DFFX1 + PLACED ( 20000 32400 ) N ;
- u_dff_a3 DFFX1 + PLACED ( 20000 43600 ) N ;
- u_dff_b0 DFFX1 + PLACED ( 32000 15600 ) FS ;
- u_dff_b1 DFFX1 + PLACED ( 32000 26800 ) FS ;
- u_dff_b2 DFFX1 + PLACED ( 32000 38000 ) FS ;
- u_dff_b3 DFFX1 + PLACED ( 32000 49200 ) FS ;
- u_nand_0 NAND2X1 + PLACED ( 48000 10000 ) N ;
- u_nand_1 NAND2X1 + PLACED ( 48000 21200 ) FN ;
- u_nand_2 NAND2X1 + PLACED ( 48000 32400 ) N ;
- u_nand_3 NAND2X1 + PLACED ( 48000 43600 ) FN ;
- u_nor_0 NOR2X1 + PLACED ( 56000 15600 ) S ;
- u_nor_1 NOR2X1 + PLACED ( 56000 26800 ) FS ;
- u_nor_2 NOR2X1 + PLACED ( 56000 38000 ) S ;
- u_nor_3 NOR2X1 + PLACED ( 56000 49200 ) FS ;
- u_mux_0 MUX2X1 + PLACED ( 70000 10000 ) N ;
- u_mux_1 MUX2X1 + PLACED ( 70000 21200 ) N ;
- u_mux_2 MUX2X1 + PLACED ( 70000 32400 ) N ;
- u_mux_3 MUX2X1 + PLACED ( 70000 43600 ) N ;
- u_buf_out0 BUFX1 + PLACED ( 88000 15600 ) FS ;
- u_buf_out1 BUFX1 + PLACED ( 88000 26800 ) FS ;
END COMPONENTS

PINS 14 ;
- clk + NET clk + DIRECTION INPUT + USE CLOCK
  + LAYER M2 ( -120 -300 ) ( 120 300 )
  + FIXED ( 12400 300 ) N ;
- rst_n + NET rst_n + DIRECTION INPUT + USE SIGNAL
  + LAYER M2 ( -120 -300 ) ( 120 300 )
  + FIXED ( 15600 79700 ) S ;
- a[0] + NET a[0] + DIRECTION INPUT + USE SIGNAL
  + LAYER M1 ( -300 -120 ) ( 300 120 )
  + FIXED ( 300 12000 ) N ;
- a[1] + NET a[1] + DIRECTION INPUT + USE SIGNAL
  + LAYER M1 ( -300 -120 ) ( 300 120 )
  + FIXED ( 300 23200 ) N ;
- a[2] + NET a[2] + DIRECTION INPUT + USE SIGNAL
  + LAYER M1 ( -300 -120 ) ( 300 120 )
  + FIXED ( 300 34400 ) N ;
- a[3] + NET a[3] + DIRECTION INPUT + USE SIGNAL
  + LAYER M1 ( -300 -120 ) ( 300 120 )
  + FIXED ( 300 45600 ) N ;
- b[0] + NET b[0] + DIRECTION INPUT + USE SIGNAL
  + LAYER M2 ( -120 -300 ) ( 120 300 )
  + FIXED ( 32400 79700 ) S ;
- b[1] + NET b[1] + DIRECTION INPUT + USE SIGNAL
  + LAYER M2 ( -120 -300 ) ( 120 300 )
  + FIXED ( 36400 79700 ) S ;
- b[2] + NET b[2] + DIRECTION INPUT + USE SIGNAL
  + LAYER M2 ( -120 -300 ) ( 120 300 )
  + FIXED ( 40400 79700 ) S ;
- b[3] + NET b[3] + DIRECTION INPUT + USE SIGNAL
  + LAYER M2 ( -120 -300 ) ( 120 300 )
  + FIXED ( 44400 79700 ) S ;
- out[0] + NET out[0] + DIRECTION OUTPUT + USE SIGNAL
  + LAYER M1 ( -300 -120 ) ( 300 120 )
  + FIXED ( 119700 17600 ) N ;
- out[1] + NET out[1] + DIRECTION OUTPUT + USE SIGNAL
  + LAYER M1 ( -300 -120 ) ( 300 120 )
  + FIXED ( 119700 28800 ) N ;
- out[2] + NET out[2] + DIRECTION OUTPUT + USE SIGNAL
  + LAYER M3 ( -300 -150 ) ( 300 150 )
  + FIXED ( 119700 34400 ) N ;
- out[3] + NET out[3] + DIRECTION OUTPUT + USE SIGNAL
  + LAYER M3 ( -300 -150 ) ( 300 150 )
  + FIXED ( 119700 45600 ) N ;
END PINS

SPECIALNETS 2 ;
- VDD ( * VDD! ) + USE POWER
  + ROUTED M1 400 + SHAPE FOLLOWPIN ( 10000 15600 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 26800 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 38000 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 49200 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 60400 ) ( 110000 * )
  + NEW M3 1000 + SHAPE STRIPE ( 10000 15600 ) ( 110000 * )
  + NEW M3 1000 + SHAPE STRIPE ( 10000 38000 ) ( 110000 * )
  + NEW M3 1000 + SHAPE STRIPE ( 10000 60400 ) ( 110000 * )
  + NEW M4 1200 + SHAPE STRIPE ( 18000 6000 ) ( * 70000 )
  + NEW M4 1200 + SHAPE STRIPE ( 58000 6000 ) ( * 70000 )
  + NEW M4 1200 + SHAPE STRIPE ( 98000 6000 ) ( * 70000 ) ;
- VSS ( * VSS! ) + USE GROUND
  + ROUTED M1 400 + SHAPE FOLLOWPIN ( 10000 10000 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 21200 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 32400 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 43600 ) ( 110000 * )
  + NEW M1 400 + SHAPE FOLLOWPIN ( 10000 54800 ) ( 110000 * )
  + NEW M3 1000 + SHAPE STRIPE ( 10000 21200 ) ( 110000 * )
  + NEW M3 1000 + SHAPE STRIPE ( 10000 43600 ) ( 110000 * )
  + NEW M4 1200 + SHAPE STRIPE ( 38000 6000 ) ( * 70000 )
  + NEW M4 1200 + SHAPE STRIPE ( 78000 6000 ) ( * 70000 ) ;
END SPECIALNETS

NETS 16 ;
- clk ( PIN clk ) ( u_inv_clk A ) ( u_dff_a0 CLK ) ( u_dff_a1 CLK ) ( u_dff_a2 CLK ) ( u_dff_a3 CLK ) ( u_dff_b0 CLK ) ( u_dff_b1 CLK ) ( u_dff_b2 CLK ) ( u_dff_b3 CLK )
  + USE CLOCK
  + ROUTED M2 320 ( 12400 300 ) ( 12400 12000 ) VIA12_DEF
    NEW M1 280 ( 12400 12000 ) ( 22400 * ) VIA12_DEF
    NEW M2 320 ( 22400 12000 ) ( * 52000 ) VIA23_DEF
    NEW M3 400 ( 22400 18000 ) ( 34400 * ) VIA23_DEF
    NEW M2 320 ( 34400 18000 ) ( * 52000 ) ;
- rst_n ( PIN rst_n ) ( u_inv_rst A ) ( u_dff_a0 RST_N ) ( u_dff_a1 RST_N ) ( u_dff_a2 RST_N ) ( u_dff_a3 RST_N )
  + USE SIGNAL
  + ROUTED M2 320 ( 15600 79700 ) ( * 12400 ) VIA12_DEF
    NEW M1 280 ( 15600 12400 ) ( 24200 * ) ;
- a[0] ( PIN a[0] ) ( u_dff_a0 D )
  + ROUTED M1 280 ( 300 12000 ) ( 20600 * ) ;
- a[1] ( PIN a[1] ) ( u_dff_a1 D )
  + ROUTED M1 280 ( 300 23200 ) ( 20600 * ) ;
- a[2] ( PIN a[2] ) ( u_dff_a2 D )
  + ROUTED M1 280 ( 300 34400 ) ( 20600 * ) ;
- a[3] ( PIN a[3] ) ( u_dff_a3 D )
  + ROUTED M1 280 ( 300 45600 ) ( 20600 * ) ;
- b[0] ( PIN b[0] ) ( u_dff_b0 D )
  + ROUTED M2 320 ( 32400 79700 ) ( * 18000 ) VIA12_DEF ;
- b[1] ( PIN b[1] ) ( u_dff_b1 D )
  + ROUTED M2 320 ( 36400 79700 ) ( * 29200 ) VIA12_DEF
    NEW M1 280 ( 36400 29200 ) ( 32600 * ) ;
- b[2] ( PIN b[2] ) ( u_dff_b2 D )
  + ROUTED M2 320 ( 40400 79700 ) ( * 40400 ) VIA12_DEF
    NEW M1 280 ( 40400 40400 ) ( 32600 * ) ;
- b[3] ( PIN b[3] ) ( u_dff_b3 D )
  + ROUTED M2 320 ( 44400 79700 ) ( * 51600 ) VIA12_DEF
    NEW M1 280 ( 44400 51600 ) ( 32600 * ) ;
- n_s1_0 ( u_dff_a0 Q ) ( u_nand_0 A ) ( u_nor_0 A )
  + ROUTED M1 280 ( 26600 12400 ) ( 48400 * ) VIA12_DEF
    NEW M2 320 ( 48400 12400 ) ( * 18000 ) VIA12_DEF
    NEW M1 280 ( 48400 18000 ) ( 56400 * ) ;
- n_s1_1 ( u_dff_a1 Q ) ( u_nand_1 A ) ( u_nor_1 A )
  + ROUTED M1 280 ( 26600 23600 ) ( 48400 * ) VIA12_DEF
    NEW M2 320 ( 48400 23600 ) ( * 29200 ) VIA12_DEF
    NEW M1 280 ( 48400 29200 ) ( 56400 * ) ;
- out[0] ( u_mux_0 Y ) ( u_buf_out0 A ) ( PIN out[0] )
  + ROUTED M1 280 ( 74200 12800 ) ( 88400 * ) VIA12_DEF
    NEW M2 320 ( 88400 12800 ) ( * 17600 ) VIA12_DEF
    NEW M1 280 ( 88400 17600 ) ( 119700 * ) ;
- out[1] ( u_mux_1 Y ) ( u_buf_out1 A ) ( PIN out[1] )
  + ROUTED M1 280 ( 74200 24000 ) ( 88400 * ) VIA12_DEF
    NEW M2 320 ( 88400 24000 ) ( * 28800 ) VIA12_DEF
    NEW M1 280 ( 88400 28800 ) ( 119700 * ) ;
- out[2] ( u_mux_2 Y ) ( PIN out[2] )
  + ROUTED M1 280 ( 74200 34400 ) ( 80000 * ) VIA12_DEF
    NEW M2 320 ( 80000 34400 ) ( * 34400 ) VIA23_DEF
    NEW M3 400 ( 80000 34400 ) ( 119700 * ) ;
- out[3] ( u_mux_3 Y ) ( PIN out[3] )
  + ROUTED M1 280 ( 74200 45600 ) ( 82000 * ) VIA12_DEF
    NEW M2 320 ( 82000 45600 ) ( * 45600 ) VIA23_DEF
    NEW M3 400 ( 82000 45600 ) ( 119700 * ) ;
END NETS

END DESIGN
`;

// ============================================================================
// Suite 2: Mixed-Signal SoC (Polygon Die + Macro + .lyp)
// ============================================================================

const MIXED_SIGNAL_LEF = `VERSION 5.8 ;
BUSBITCHARS "[]" ;
DIVIDERCHAR "/" ;

UNITS
  DATABASE MICRONS 1000 ;
END UNITS

MANUFACTURINGGRID 0.005 ;

SITE core
  CLASS CORE ;
  SYMMETRY Y ;
  SIZE 0.500 BY 3.000 ;
END core

SITE iosite
  CLASS PAD ;
  SYMMETRY X Y ;
  SIZE 20.000 BY 40.000 ;
END iosite

LAYER POLY
  TYPE MASTERSLICE ;
END POLY

LAYER CONT
  TYPE CUT ;
  SPACING 0.140 ;
END CONT

LAYER M1
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.500 ;
  WIDTH 0.160 ;
  MINWIDTH 0.140 ;
  SPACING 0.160 ;
END M1

LAYER VIA1
  TYPE CUT ;
  SPACING 0.160 ;
END VIA1

LAYER M2
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 0.500 ;
  WIDTH 0.180 ;
  MINWIDTH 0.160 ;
  SPACING 0.180 ;
END M2

LAYER VIA2
  TYPE CUT ;
  SPACING 0.180 ;
END VIA2

LAYER M3
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 1.000 ;
  WIDTH 0.220 ;
  MINWIDTH 0.200 ;
  SPACING 0.220 ;
END M3

LAYER VIA3
  TYPE CUT ;
  SPACING 0.220 ;
END VIA3

LAYER M4
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 1.000 ;
  WIDTH 0.300 ;
  MINWIDTH 0.260 ;
  SPACING 0.300 ;
END M4

LAYER VIA4
  TYPE CUT ;
  SPACING 0.300 ;
END VIA4

LAYER M5
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 2.000 ;
  WIDTH 0.500 ;
  MINWIDTH 0.400 ;
  SPACING 0.500 ;
END M5

VIA VIA12 DEFAULT
  LAYER M1 ;
    RECT -0.120 -0.080 0.120 0.080 ;
  LAYER VIA1 ;
    RECT -0.080 -0.080 0.080 0.080 ;
  LAYER M2 ;
    RECT -0.090 -0.120 0.090 0.120 ;
END VIA12

VIA VIA23 DEFAULT
  LAYER M2 ;
    RECT -0.140 -0.090 0.140 0.090 ;
  LAYER VIA2 ;
    RECT -0.090 -0.090 0.090 0.090 ;
  LAYER M3 ;
    RECT -0.110 -0.140 0.110 0.140 ;
END VIA23

VIA VIA34 DEFAULT
  LAYER M3 ;
    RECT -0.160 -0.110 0.160 0.110 ;
  LAYER VIA3 ;
    RECT -0.110 -0.110 0.110 0.110 ;
  LAYER M4 ;
    RECT -0.150 -0.160 0.150 0.160 ;
END VIA34

VIA VIA45 DEFAULT
  LAYER M4 ;
    RECT -0.220 -0.150 0.220 0.150 ;
  LAYER VIA4 ;
    RECT -0.150 -0.150 0.150 0.150 ;
  LAYER M5 ;
    RECT -0.250 -0.220 0.250 0.220 ;
END VIA45

MACRO SRAM_64x32
  CLASS BLOCK ;
  ORIGIN 0.000 0.000 ;
  FOREIGN SRAM_64x32 0.000 0.000 ;
  SIZE 80.000 BY 60.000 ;
  SYMMETRY X Y R90 ;
  PIN CLK
    DIRECTION INPUT ;
    USE CLOCK ;
    PORT
      LAYER M2 ;
        RECT 38.000 0.000 42.000 2.000 ;
    END
  END CLK
  PIN DIN[0]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 6.000 0.000 7.000 2.000 ;
    END
  END DIN[0]
  PIN DIN[1]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 9.000 0.000 10.000 2.000 ;
    END
  END DIN[1]
  PIN DIN[2]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 12.000 0.000 13.000 2.000 ;
    END
  END DIN[2]
  PIN DIN[3]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 15.000 0.000 16.000 2.000 ;
    END
  END DIN[3]
  PIN DIN[4]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 18.000 0.000 19.000 2.000 ;
    END
  END DIN[4]
  PIN DIN[5]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 21.000 0.000 22.000 2.000 ;
    END
  END DIN[5]
  PIN DIN[6]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 24.000 0.000 25.000 2.000 ;
    END
  END DIN[6]
  PIN DIN[7]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 27.000 0.000 28.000 2.000 ;
    END
  END DIN[7]
  PIN DOUT[0]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 6.000 58.000 7.000 60.000 ;
    END
  END DOUT[0]
  PIN DOUT[1]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 9.000 58.000 10.000 60.000 ;
    END
  END DOUT[1]
  PIN DOUT[2]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 12.000 58.000 13.000 60.000 ;
    END
  END DOUT[2]
  PIN DOUT[3]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 15.000 58.000 16.000 60.000 ;
    END
  END DOUT[3]
  PIN DOUT[4]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 18.000 58.000 19.000 60.000 ;
    END
  END DOUT[4]
  PIN DOUT[5]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 21.000 58.000 22.000 60.000 ;
    END
  END DOUT[5]
  PIN DOUT[6]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 24.000 58.000 25.000 60.000 ;
    END
  END DOUT[6]
  PIN DOUT[7]
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 27.000 58.000 28.000 60.000 ;
    END
  END DOUT[7]
  PIN ADDR[0]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 0.000 10.000 2.000 11.000 ;
    END
  END ADDR[0]
  PIN ADDR[1]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 0.000 16.000 2.000 17.000 ;
    END
  END ADDR[1]
  PIN ADDR[2]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 0.000 22.000 2.000 23.000 ;
    END
  END ADDR[2]
  PIN ADDR[3]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 0.000 28.000 2.000 29.000 ;
    END
  END ADDR[3]
  PIN ADDR[4]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 0.000 34.000 2.000 35.000 ;
    END
  END ADDR[4]
  PIN ADDR[5]
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 0.000 40.000 2.000 41.000 ;
    END
  END ADDR[5]
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    PORT
      LAYER M4 ;
        RECT 2.000 4.000 78.000 6.500 ;
        RECT 2.000 53.500 78.000 56.000 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    PORT
      LAYER M4 ;
        RECT 2.000 8.000 78.000 10.500 ;
        RECT 2.000 49.500 78.000 52.000 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 3.000 3.000 77.000 57.000 ;
    LAYER M2 ;
      RECT 3.000 3.000 77.000 57.000 ;
    LAYER M3 ;
      RECT 3.000 3.000 77.000 57.000 ;
  END
END SRAM_64x32

MACRO PLL_ANALOG
  CLASS BLOCK ;
  ORIGIN 0.000 0.000 ;
  FOREIGN PLL_ANALOG 0.000 0.000 ;
  SIZE 70.000 BY 70.000 ;
  SYMMETRY X Y R90 ;
  PIN REF_CLK
    DIRECTION INPUT ;
    USE CLOCK ;
    PORT
      LAYER M3 ;
        RECT 0.000 32.000 3.000 35.000 ;
    END
  END REF_CLK
  PIN CLK_OUT
    DIRECTION OUTPUT ;
    USE CLOCK ;
    PORT
      LAYER M3 ;
        RECT 67.000 32.000 70.000 35.000 ;
    END
  END CLK_OUT
  PIN LOCK
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M2 ;
        RECT 33.000 0.000 36.000 3.000 ;
    END
  END LOCK
  PIN AVDD
    DIRECTION INOUT ;
    USE POWER ;
    PORT
      LAYER M4 ;
        POLYGON 4.000 4.000
                66.000 4.000
                66.000 66.000
                4.000 66.000
                4.000 62.000
                62.000 62.000
                62.000 8.000
                4.000 8.000 ;
    END
  END AVDD
  PIN AVSS
    DIRECTION INOUT ;
    USE GROUND ;
    PORT
      LAYER M4 ;
        RECT 10.000 6.000 60.000 8.000 ;
    END
  END AVSS
  OBS
    LAYER M4 ;
      POLYGON 14.000 14.000
              56.000 14.000
              56.000 56.000
              14.000 56.000
              14.000 22.000
              20.000 22.000
              20.000 50.000
              50.000 50.000
              50.000 20.000
              14.000 20.000 ;
    LAYER M5 ;
      POLYGON 18.000 18.000
              52.000 18.000
              52.000 52.000
              18.000 52.000
              18.000 45.000
              45.000 45.000
              45.000 25.000
              25.000 25.000
              25.000 38.000
              18.000 38.000 ;
  END
END PLL_ANALOG

MACRO IO_PAD
  CLASS PAD ;
  ORIGIN 0.000 0.000 ;
  FOREIGN IO_PAD 0.000 0.000 ;
  SIZE 20.000 BY 40.000 ;
  SYMMETRY X Y ;
  SITE iosite ;
  PIN PAD
    DIRECTION INOUT ;
    USE SIGNAL ;
    PORT
      LAYER M5 ;
        RECT 2.000 2.000 18.000 18.000 ;
    END
  END PAD
  PIN CORE_IO
    DIRECTION INOUT ;
    USE SIGNAL ;
    PORT
      LAYER M3 ;
        RECT 8.000 36.000 12.000 40.000 ;
    END
  END CORE_IO
  PIN VDDIO
    DIRECTION INOUT ;
    USE POWER ;
    PORT
      LAYER M4 ;
        RECT 0.000 24.000 20.000 28.000 ;
    END
  END VDDIO
  PIN VSSIO
    DIRECTION INOUT ;
    USE GROUND ;
    PORT
      LAYER M4 ;
        RECT 0.000 30.000 20.000 34.000 ;
    END
  END VSSIO
  OBS
    LAYER M1 ;
      RECT 1.000 1.000 19.000 38.000 ;
    LAYER M2 ;
      RECT 1.000 1.000 19.000 38.000 ;
    LAYER M3 ;
      RECT 1.000 1.000 19.000 22.000 ;
    LAYER M4 ;
      RECT 1.000 1.000 19.000 22.000 ;
  END
END IO_PAD

MACRO INVX1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN INVX1 0.000 0.000 ;
  SIZE 1.000 BY 3.000 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.160 0.800 0.340 2.000 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.660 0.800 0.840 2.000 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.750 1.000 3.000 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.000 0.250 ;
    END
  END VSS
  OBS
    LAYER POLY ;
      RECT 0.430 0.350 0.570 2.650 ;
  END
END INVX1

MACRO BUF_X4
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN BUF_X4 0.000 0.000 ;
  SIZE 2.500 BY 3.000 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.200 0.750 0.400 2.100 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 2.100 0.750 2.300 2.100 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.750 2.500 3.000 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 2.500 0.250 ;
    END
  END VSS
  OBS
    LAYER POLY ;
      RECT 0.650 0.350 0.800 2.650 ;
      RECT 1.500 0.350 1.650 2.650 ;
    LAYER M2 ;
      RECT 0.800 1.200 1.700 1.600 ;
  END
END BUF_X4

MACRO DFF_R
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN DFF_R 0.000 0.000 ;
  SIZE 4.000 BY 3.000 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN D
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.250 0.800 0.450 2.000 ;
    END
  END D
  PIN CLK
    DIRECTION INPUT ;
    USE CLOCK ;
    PORT
      LAYER M1 ;
        RECT 1.350 0.750 1.550 2.100 ;
    END
  END CLK
  PIN RN
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 2.350 0.800 2.550 2.000 ;
    END
  END RN
  PIN Q
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 3.550 0.800 3.750 2.100 ;
    END
  END Q
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.750 4.000 3.000 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 4.000 0.250 ;
    END
  END VSS
  OBS
    LAYER POLY ;
      RECT 0.750 0.350 0.900 2.650 ;
      RECT 1.850 0.350 2.000 2.650 ;
      RECT 2.950 0.350 3.100 2.650 ;
  END
END DFF_R

END LIBRARY
`;

function buildMixedSignalSocDef(): string {
  const orientations = ['N', 'S', 'E', 'W', 'FN', 'FS', 'FE', 'FW'] as const;
  const stdMacros = ['INVX1', 'BUF_X4', 'DFF_R'] as const;

  const lines: string[] = [
    'VERSION 5.8 ;',
    'DIVIDERCHAR "/" ;',
    'BUSBITCHARS "[]" ;',
    'DESIGN soc_top ;',
    'UNITS DISTANCE MICRONS 1000 ;',
    '',
    'DIEAREA ( 0 0 ) ( 300000 0 ) ( 300000 180000 ) ( 180000 180000 ) ( 180000 300000 ) ( 0 300000 ) ;',
    '',
  ];

  // Rows in the lower-left and upper-left digital regions
  for (let r = 0; r < 12; r++) {
    const y = 135000 + r * 3000;
    const orient = r % 2 === 0 ? 'N' : 'FS';
    lines.push(`ROW ROW_DIG_${r} core 45000 ${y} ${orient} DO 240 BY 1 STEP 500 0 ;`);
  }
  for (let r = 0; r < 10; r++) {
    const y = 210000 + r * 3000;
    const orient = r % 2 === 0 ? 'N' : 'FS';
    lines.push(`ROW ROW_TOP_${r} core 45000 ${y} ${orient} DO 220 BY 1 STEP 500 0 ;`);
  }

  lines.push(
    '',
    'TRACKS X 500 DO 600 STEP 500 LAYER M1 M3 M5 ;',
    'TRACKS Y 500 DO 600 STEP 500 LAYER M2 M4 ;',
    '',
    'GCELLGRID X 0 DO 31 STEP 10000 ;',
    'GCELLGRID Y 0 DO 31 STEP 10000 ;',
    '',
    'REGIONS 2 ;',
    '- reg_digital ( 45000 135000 ) ( 165000 245000 ) + TYPE FENCE ;',
    '- reg_analog ( 185000 45000 ) ( 275000 140000 ) + TYPE GUIDE ;',
    'END REGIONS',
    '',
    'BLOCKAGES 2 ;',
    '- LAYER M1 + RECT ( 192000 52000 ) ( 268000 128000 ) ;',
    '- PLACEMENT + RECT ( 188000 48000 ) ( 272000 132000 ) ;',
    'END BLOCKAGES',
    '',
  );

  // Build components: 1 SRAM, 1 PLL, 8 IO_PADs, 64 stdcells covering all 8 orientations
  const comps: string[] = [];
  comps.push('- u_sram0 SRAM_64x32 + FIXED ( 55000 55000 ) N ;');
  comps.push('- u_pll0 PLL_ANALOG + FIXED ( 195000 55000 ) N ;');

  // 8 IO_PADs along perimeter
  comps.push('- u_pad_s0 IO_PAD + FIXED ( 60000 0 ) N ;');
  comps.push('- u_pad_s1 IO_PAD + FIXED ( 140000 0 ) N ;');
  comps.push('- u_pad_s2 IO_PAD + FIXED ( 220000 0 ) N ;');
  comps.push('- u_pad_w0 IO_PAD + FIXED ( 0 70000 ) E ;');
  comps.push('- u_pad_w1 IO_PAD + FIXED ( 0 180000 ) E ;');
  comps.push('- u_pad_n0 IO_PAD + FIXED ( 60000 260000 ) S ;');
  comps.push('- u_pad_n1 IO_PAD + FIXED ( 120000 260000 ) S ;');
  comps.push('- u_pad_e0 IO_PAD + FIXED ( 260000 70000 ) W ;');

  for (let i = 0; i < 64; i++) {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const orient = orientations[i % orientations.length];
    const macro = stdMacros[i % stdMacros.length];
    const x = 50000 + col * 12000;
    const y = 138000 + row * 6000;
    comps.push(`- u_cell_${i} ${macro} + PLACED ( ${x} ${y} ) ${orient} ;`);
  }

  lines.push(`COMPONENTS ${comps.length} ;`);
  lines.push(...comps);
  lines.push('END COMPONENTS', '');

  lines.push(
    'PINS 6 ;',
    '- pad_ref_clk + NET ref_clk + DIRECTION INPUT + USE CLOCK + LAYER M5 ( -2000 -2000 ) ( 2000 2000 ) + FIXED ( 70000 10000 ) N ;',
    '- pad_rst_n + NET rst_n + DIRECTION INPUT + USE SIGNAL + LAYER M5 ( -2000 -2000 ) ( 2000 2000 ) + FIXED ( 150000 10000 ) N ;',
    '- pad_din0 + NET din0 + DIRECTION INPUT + USE SIGNAL + LAYER M5 ( -2000 -2000 ) ( 2000 2000 ) + FIXED ( 10000 80000 ) E ;',
    '- pad_dout0 + NET dout0 + DIRECTION OUTPUT + USE SIGNAL + LAYER M5 ( -2000 -2000 ) ( 2000 2000 ) + FIXED ( 70000 290000 ) S ;',
    '- pad_lock + NET pll_lock + DIRECTION OUTPUT + USE SIGNAL + LAYER M5 ( -2000 -2000 ) ( 2000 2000 ) + FIXED ( 290000 80000 ) W ;',
    '- pad_clk_out + NET pll_clk + DIRECTION OUTPUT + USE CLOCK + LAYER M5 ( -2000 -2000 ) ( 2000 2000 ) + FIXED ( 130000 290000 ) S ;',
    'END PINS',
    '',
    'SPECIALNETS 4 ;',
    '- VDD ( * VDD ) + USE POWER',
    '  + ROUTED M4 2500 + SHAPE RING ( 42000 42000 ) ( 172000 42000 ) ( 172000 252000 ) ( 42000 252000 ) ( 42000 42000 )',
    '  + NEW M3 1000 + SHAPE STRIPE ( 45000 140000 ) ( 165000 * )',
    '  + NEW M3 1000 + SHAPE STRIPE ( 45000 165000 ) ( 165000 * )',
    '  + NEW M3 1000 + SHAPE STRIPE ( 45000 220000 ) ( 165000 * ) ;',
    '- VSS ( * VSS ) + USE GROUND',
    '  + ROUTED M4 2500 + SHAPE RING ( 37000 37000 ) ( 177000 37000 ) ( 177000 257000 ) ( 37000 257000 ) ( 37000 37000 )',
    '  + NEW M3 1000 + SHAPE STRIPE ( 45000 152000 ) ( 165000 * )',
    '  + NEW M3 1000 + SHAPE STRIPE ( 45000 177000 ) ( 165000 * )',
    '  + NEW M3 1000 + SHAPE STRIPE ( 45000 232000 ) ( 165000 * ) ;',
    '- AVDD ( u_pll0 AVDD ) + USE POWER',
    '  + ROUTED M5 3000 + SHAPE RING ( 188000 48000 ) ( 272000 48000 ) ( 272000 132000 ) ( 188000 132000 ) ( 188000 48000 ) ;',
    '- AVSS ( u_pll0 AVSS ) + USE GROUND',
    '  + ROUTED M4 2000 + SHAPE STRIPE ( 195000 44000 ) ( 265000 * ) ;',
    'END SPECIALNETS',
    '',
    'NETS 6 ;',
    '- ref_clk ( PIN pad_ref_clk ) ( u_pad_s0 CORE_IO ) ( u_pll0 REF_CLK ) + USE CLOCK',
    '  + ROUTED M3 400 ( 70000 40000 ) ( 195000 * ) VIA23',
    '    NEW M2 300 ( 195000 40000 ) ( * 88000 ) ;',
    '- pll_clk ( u_pll0 CLK_OUT ) ( u_sram0 CLK ) ( u_cell_2 CLK ) ( PIN pad_clk_out ) + USE CLOCK',
    '  + ROUTED M3 400 ( 265000 88000 ) ( 265000 136000 ) ( 95000 * ) VIA12',
    '    NEW M2 300 ( 95000 136000 ) ( * 55000 ) ;',
    '- pll_lock ( u_pll0 LOCK ) ( PIN pad_lock )',
    '  + ROUTED M2 300 ( 229500 55000 ) ( * 80000 ) VIA23',
    '    NEW M3 400 ( 229500 80000 ) ( 290000 * ) ;',
    '- din0 ( PIN pad_din0 ) ( u_sram0 DIN[0] )',
    '  + ROUTED M3 300 ( 10000 80000 ) ( 61500 * ) VIA12',
    '    NEW M2 250 ( 61500 80000 ) ( * 55000 ) ;',
    '- dout0 ( u_sram0 DOUT[0] ) ( u_cell_0 A ) ( PIN pad_dout0 )',
    '  + ROUTED M2 250 ( 61500 115000 ) ( * 138000 ) VIA23',
    '    NEW M3 300 ( 61500 138000 ) ( 70000 * ) VIA23',
    '    NEW M2 250 ( 70000 138000 ) ( * 290000 ) ;',
    '- rst_n ( PIN pad_rst_n ) ( u_cell_2 RN ) ( u_cell_5 RN )',
    '  + ROUTED M2 250 ( 150000 10000 ) ( * 138000 ) VIA12',
    '    NEW M1 200 ( 150000 138000 ) ( 74000 * ) ;',
    'END NETS',
    '',
    'END DESIGN',
  );

  return lines.join('\n') + '\n';
}

const MIXED_SIGNAL_LYP = `<?xml version="1.0" encoding="utf-8"?>
<layer-properties>
  <properties>
    <frame-color>#86efac</frame-color>
    <fill-color>#86efac</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I5</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>POLY</name>
    <source>10/0@1</source>
  </properties>
  <properties>
    <frame-color>#3b82f6</frame-color>
    <fill-color>#3b82f6</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I9</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>M1</name>
    <source>11/0@1</source>
  </properties>
  <properties>
    <frame-color>#a5b4fc</frame-color>
    <fill-color>#a5b4fc</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I0</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>VIA1</name>
    <source>12/0@1</source>
  </properties>
  <properties>
    <frame-color>#ef4444</frame-color>
    <fill-color>#ef4444</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I5</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>M2</name>
    <source>13/0@1</source>
  </properties>
  <properties>
    <frame-color>#f0abfc</frame-color>
    <fill-color>#f0abfc</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I0</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>VIA2</name>
    <source>14/0@1</source>
  </properties>
  <properties>
    <frame-color>#facc15</frame-color>
    <fill-color>#facc15</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I9</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>M3</name>
    <source>15/0@1</source>
  </properties>
  <properties>
    <frame-color>#fef08a</frame-color>
    <fill-color>#fef08a</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I0</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>VIA3</name>
    <source>16/0@1</source>
  </properties>
  <properties>
    <frame-color>#22c55e</frame-color>
    <fill-color>#22c55e</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I5</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>M4</name>
    <source>17/0@1</source>
  </properties>
  <properties>
    <frame-color>#67e8f9</frame-color>
    <fill-color>#67e8f9</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I0</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>VIA4</name>
    <source>18/0@1</source>
  </properties>
  <properties>
    <frame-color>#e879f9</frame-color>
    <fill-color>#e879f9</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I9</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>false</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>false</xfill>
    <animation>0</animation>
    <name>M5</name>
    <source>19/0@1</source>
  </properties>
  <properties>
    <frame-color>#f97316</frame-color>
    <fill-color>#f97316</fill-color>
    <brightness>0</brightness>
    <dither-pattern>I1</dither-pattern>
    <line-style/>
    <valid>true</valid>
    <visible>true</visible>
    <transparent>true</transparent>
    <width>1</width>
    <marked>false</marked>
    <xfill>true</xfill>
    <animation>0</animation>
    <name>OBS</name>
    <source>255/0@1</source>
  </properties>
</layer-properties>
`;

// ============================================================================
// Suite 3: DRC Rule Violation Showcase
// ============================================================================

const DRC_SHOWCASE_LEF = `VERSION 5.8 ;
BUSBITCHARS "[]" ;
DIVIDERCHAR "/" ;

UNITS
  DATABASE MICRONS 1000 ;
END UNITS

MANUFACTURINGGRID 0.005 ;

SITE core
  CLASS CORE ;
  SYMMETRY Y ;
  SIZE 0.500 BY 2.500 ;
END core

LAYER M1
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.400 ;
  WIDTH 0.140 ;
  MINWIDTH 0.140 ;
  SPACING 0.140 ;
  AREA 0.060 ;
END M1

LAYER VIA1
  TYPE CUT ;
  SPACING 0.160 ;
END VIA1

LAYER M2
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 0.400 ;
  WIDTH 0.160 ;
  MINWIDTH 0.160 ;
  SPACING 0.160 ;
END M2

LAYER VIA2
  TYPE CUT ;
  SPACING 0.200 ;
END VIA2

LAYER M3
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.600 ;
  WIDTH 0.200 ;
  MINWIDTH 0.200 ;
  SPACING 0.200 ;
END M3

VIA VIA12 DEFAULT
  LAYER M1 ;
    RECT -0.100 -0.070 0.100 0.070 ;
  LAYER VIA1 ;
    RECT -0.070 -0.070 0.070 0.070 ;
  LAYER M2 ;
    RECT -0.080 -0.100 0.080 0.100 ;
END VIA12

VIA VIA23 DEFAULT
  LAYER M2 ;
    RECT -0.120 -0.080 0.120 0.080 ;
  LAYER VIA2 ;
    RECT -0.080 -0.080 0.080 0.080 ;
  LAYER M3 ;
    RECT -0.100 -0.120 0.100 0.120 ;
END VIA23

MACRO INV_STD
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN INV_STD 0.000 0.000 ;
  SIZE 1.000 BY 2.500 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.150 0.600 0.350 1.800 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.650 0.600 0.850 1.800 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.300 1.000 2.500 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.000 0.200 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 0.400 0.500 0.600 2.000 ;
  END
END INV_STD

MACRO BUF_STD
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN BUF_STD 0.000 0.000 ;
  SIZE 1.500 BY 2.500 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.150 0.600 0.350 1.800 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 1.150 0.600 1.350 1.800 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.300 1.500 2.500 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.500 0.200 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 0.550 0.500 0.950 2.000 ;
  END
END BUF_STD

END LIBRARY
`;

const DRC_SHOWCASE_DEF = `VERSION 5.8 ;
DIVIDERCHAR "/" ;
BUSBITCHARS "[]" ;
DESIGN drc_test ;
UNITS DISTANCE MICRONS 1000 ;

DIEAREA ( 0 0 ) ( 40000 30000 ) ;

ROW ROW_0 core 2000 5000 N DO 72 BY 1 STEP 500 0 ;
ROW ROW_1 core 2000 10000 FS DO 72 BY 1 STEP 500 0 ;
ROW ROW_2 core 2000 15000 N DO 72 BY 1 STEP 500 0 ;
ROW ROW_3 core 2000 20000 FS DO 72 BY 1 STEP 500 0 ;

TRACKS X 200 DO 100 STEP 400 LAYER M1 M3 ;
TRACKS Y 200 DO 75 STEP 400 LAYER M2 ;

COMPONENTS 7 ;
- u_clean_1 INV_STD + PLACED ( 4000 15000 ) N ;
- u_clean_2 BUF_STD + PLACED ( 8000 15000 ) N ;
- u_ovlp_1 INV_STD + PLACED ( 4000 5000 ) N ;
- u_ovlp_2 INV_STD + PLACED ( 4500 5000 ) N ;
- u_out_of_die BUF_STD + PLACED ( 42000 12000 ) N ;
- u_missing UNKNOWN_CELL_X9 + PLACED ( 14000 5000 ) N ;
- u_unplaced INV_STD + UNPLACED ;
END COMPONENTS

PINS 2 ;
- in_sig + NET n_clean + DIRECTION INPUT + USE SIGNAL + LAYER M3 ( -100 -100 ) ( 100 100 ) + FIXED ( 100 16000 ) N ;
- out_sig + NET n_clean + DIRECTION OUTPUT + USE SIGNAL + LAYER M3 ( -100 -100 ) ( 100 100 ) + FIXED ( 39900 16000 ) N ;
END PINS

NETS 6 ;
- n_clean ( PIN in_sig ) ( u_clean_1 A ) ( u_clean_2 Y ) ( PIN out_sig )
  + ROUTED M3 200 ( 100 16000 ) ( 39900 16000 ) ;
- n_min_width ( u_clean_1 Y )
  + ROUTED M1 80 ( 4000 22000 ) ( 12000 22000 ) ;
- n_space_a ( u_clean_2 A )
  + ROUTED M2 160 ( 18000 18000 ) ( 18000 26000 ) ;
- n_space_b ( u_ovlp_1 Y )
  + ROUTED M2 160 ( 18220 18000 ) ( 18220 26000 ) ;
- sig_a ( u_ovlp_1 A )
  + ROUTED M2 200 ( 24000 22000 ) ( 32000 22000 ) ;
- sig_b ( u_ovlp_2 A )
  + ROUTED M2 200 ( 28000 18000 ) ( 28000 26000 ) ;
END NETS

END DESIGN
`;

export const SAMPLE_SUITES: SampleSuite[] = [
  {
    id: 'gcd_stdcell',
    name: 'ALU Core (Tech LEF + Routed DEF)',
    description:
      'Standard-cell ALU datapath with full Tech LEF rules, VIARULE definitions, multi-line polygon pins, 4-edge I/O pins, followpin/stripe power grid, and wildcard-routed DEF nets.',
    tags: ['LEF 5.8', 'DEF 5.8', 'StdCell', 'Routed'],
    files: [
      { name: 'tech_and_cells.lef', content: ALU_CORE_LEF },
      { name: 'alu_core.def', content: ALU_CORE_DEF },
    ],
  },
  {
    id: 'mixed_signal_soc',
    name: 'Mixed-Signal SoC (Polygon Die + Macro + .lyp)',
    description:
      'L-shaped 6-vertex die floorplan with SRAM_64x32 block macro, PLL_ANALOG concave inductor/guard-ring polygons, IO pads, 64+ standard cells across all 8 DEF orientations, blockages, regions, and KLayout .lyp styling.',
    tags: ['LEF 5.8', 'DEF 5.8', 'Mixed-Signal', 'Macro', 'KLayout .lyp'],
    files: [
      { name: 'soc_macros.lef', content: MIXED_SIGNAL_LEF },
      { name: 'soc_top.def', content: buildMixedSignalSocDef() },
      { name: 'soc_layers.lyp', content: MIXED_SIGNAL_LYP },
    ],
  },
  {
    id: 'drc_showcase',
    name: 'DRC Rule Violation Showcase',
    description:
      'Intentional violation testbench demonstrating MIN_WIDTH, MIN_SPACING, SHORT, COMPONENT_OVERLAP, OUT_OF_DIE, MISSING_MACRO, and UNPLACED_COMPONENT checks.',
    tags: ['DRC', 'LEF 5.8', 'DEF 5.8', 'Verification'],
    files: [
      { name: 'drc_rules.lef', content: DRC_SHOWCASE_LEF },
      { name: 'drc_test.def', content: DRC_SHOWCASE_DEF },
    ],
  },
];

// ============================================================================
// Deterministic 25,000-Cell Large Design Benchmark Generator
// ============================================================================

const BENCH_CELLS_LEF = `VERSION 5.8 ;
BUSBITCHARS "[]" ;
DIVIDERCHAR "/" ;

UNITS
  DATABASE MICRONS 1000 ;
END UNITS

MANUFACTURINGGRID 0.005 ;

SITE core
  CLASS CORE ;
  SYMMETRY Y ;
  SIZE 0.500 BY 2.500 ;
END core

LAYER M1
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.400 ;
  WIDTH 0.140 ;
  MINWIDTH 0.140 ;
  SPACING 0.140 ;
END M1

LAYER VIA1
  TYPE CUT ;
  SPACING 0.160 ;
END VIA1

LAYER M2
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 0.400 ;
  WIDTH 0.160 ;
  MINWIDTH 0.160 ;
  SPACING 0.160 ;
END M2

LAYER VIA2
  TYPE CUT ;
  SPACING 0.180 ;
END VIA2

LAYER M3
  TYPE ROUTING ;
  DIRECTION HORIZONTAL ;
  PITCH 0.800 ;
  WIDTH 0.200 ;
  MINWIDTH 0.200 ;
  SPACING 0.200 ;
END M3

LAYER VIA3
  TYPE CUT ;
  SPACING 0.200 ;
END VIA3

LAYER M4
  TYPE ROUTING ;
  DIRECTION VERTICAL ;
  PITCH 0.800 ;
  WIDTH 0.240 ;
  MINWIDTH 0.240 ;
  SPACING 0.240 ;
END M4

VIA VIA12 DEFAULT
  LAYER M1 ;
    RECT -0.100 -0.070 0.100 0.070 ;
  LAYER VIA1 ;
    RECT -0.070 -0.070 0.070 0.070 ;
  LAYER M2 ;
    RECT -0.080 -0.100 0.080 0.100 ;
END VIA12

VIA VIA23 DEFAULT
  LAYER M2 ;
    RECT -0.120 -0.080 0.120 0.080 ;
  LAYER VIA2 ;
    RECT -0.080 -0.080 0.080 0.080 ;
  LAYER M3 ;
    RECT -0.100 -0.120 0.100 0.120 ;
END VIA23

MACRO INV_X1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN INV_X1 0.000 0.000 ;
  SIZE 1.000 BY 2.500 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.150 0.600 0.350 1.800 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.650 0.600 0.850 1.800 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.300 1.000 2.500 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.000 0.200 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 0.400 0.500 0.600 2.000 ;
  END
END INV_X1

MACRO NAND2_X1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN NAND2_X1 0.000 0.000 ;
  SIZE 1.500 BY 2.500 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.150 0.600 0.350 1.800 ;
    END
  END A
  PIN B
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.600 0.600 0.800 1.800 ;
    END
  END B
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 1.150 0.600 1.350 1.800 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.300 1.500 2.500 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 1.500 0.200 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 0.450 0.500 1.050 2.000 ;
  END
END NAND2_X1

MACRO BUF_X2
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN BUF_X2 0.000 0.000 ;
  SIZE 2.000 BY 2.500 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN A
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.200 0.600 0.400 1.800 ;
    END
  END A
  PIN Y
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 1.600 0.600 1.800 1.800 ;
    END
  END Y
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.300 2.000 2.500 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 2.000 0.200 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 0.600 0.500 1.400 2.000 ;
  END
END BUF_X2

MACRO DFF_X1
  CLASS CORE ;
  ORIGIN 0.000 0.000 ;
  FOREIGN DFF_X1 0.000 0.000 ;
  SIZE 2.500 BY 2.500 ;
  SYMMETRY X Y ;
  SITE core ;
  PIN D
    DIRECTION INPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 0.200 0.600 0.400 1.800 ;
    END
  END D
  PIN CLK
    DIRECTION INPUT ;
    USE CLOCK ;
    PORT
      LAYER M1 ;
        RECT 1.050 0.600 1.250 1.800 ;
    END
  END CLK
  PIN Q
    DIRECTION OUTPUT ;
    USE SIGNAL ;
    PORT
      LAYER M1 ;
        RECT 2.100 0.600 2.300 1.800 ;
    END
  END Q
  PIN VDD
    DIRECTION INOUT ;
    USE POWER ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 2.300 2.500 2.500 ;
    END
  END VDD
  PIN VSS
    DIRECTION INOUT ;
    USE GROUND ;
    SHAPE ABUTMENT ;
    PORT
      LAYER M1 ;
        RECT 0.000 0.000 2.500 0.200 ;
    END
  END VSS
  OBS
    LAYER M1 ;
      RECT 0.550 0.500 1.950 2.000 ;
  END
END DFF_X1

END LIBRARY
`;

/**
 * Deterministically generate a large placed-and-routed LEF/DEF benchmark
 * with `cellCount` components arranged in rows, power stripes + followpins,
 * boundary pins, and routed signal nets.
 */
export function generateLargeDesignBenchmark(cellCount = 25000): SampleFile[] {
  const count = Math.max(1, Math.floor(cellCount));
  const macros = ['INV_X1', 'NAND2_X1', 'BUF_X2', 'DFF_X1'] as const;
  const outPins = ['Y', 'Y', 'Y', 'Q'] as const;
  const inPins = ['A', 'A', 'A', 'D'] as const;

  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / cols));

  const margin = 5000;
  const siteStep = 500;
  const cellPitchX = 3000; // 3.0 um slot (>= max cell width 2.5 um)
  const rowPitchY = 2500; // 2.5 um row height
  const sitesPerRow = Math.ceil((cols * cellPitchX) / siteStep);

  const coreWidth = cols * cellPitchX;
  const coreHeight = rows * rowPitchY;
  const dieMaxX = margin * 2 + coreWidth;
  const dieMaxY = margin * 2 + coreHeight;

  const chunks: string[] = [
    'VERSION 5.8 ;',
    'DIVIDERCHAR "/" ;',
    'BUSBITCHARS "[]" ;',
    'DESIGN bench_25k ;',
    'UNITS DISTANCE MICRONS 1000 ;',
    '',
    `DIEAREA ( 0 0 ) ( ${dieMaxX} ${dieMaxY} ) ;`,
    '',
  ];

  // Rows
  for (let r = 0; r < rows; r++) {
    const y = margin + r * rowPitchY;
    const orient = r % 2 === 0 ? 'N' : 'FS';
    chunks.push(`ROW ROW_${r} core ${margin} ${y} ${orient} DO ${sitesPerRow} BY 1 STEP ${siteStep} 0 ;`);
  }

  // Tracks
  chunks.push(
    '',
    `TRACKS X 200 DO ${Math.ceil(dieMaxX / 400)} STEP 400 LAYER M1 M3 ;`,
    `TRACKS Y 200 DO ${Math.ceil(dieMaxY / 400)} STEP 400 LAYER M2 M4 ;`,
    '',
    `COMPONENTS ${count} ;`,
  );

  // Components
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i - r * cols;
    const x = margin + c * cellPitchX;
    const y = margin + r * rowPitchY;
    const macro = macros[i & 3];
    const orient = r % 2 === 0 ? (c % 5 === 0 ? 'FN' : 'N') : c % 5 === 0 ? 'S' : 'FS';
    chunks.push(`- u_${i} ${macro} + PLACED ( ${x} ${y} ) ${orient} ;`);
  }
  chunks.push('END COMPONENTS', '');

  // Pins along left and right edges (64 pins)
  const targetNetCount = count >= 25000 ? 2500 : Math.min(2500, Math.max(1, Math.floor(count / 2)));
  const pinCount = Math.min(64, Math.max(4, rows * 2));
  const halfPins = Math.floor(pinCount / 2);
  chunks.push(`PINS ${pinCount} ;`);
  for (let p = 0; p < halfPins; p++) {
    const py = margin + Math.min(rows - 1, p * Math.max(1, Math.floor(rows / halfPins))) * rowPitchY + 1200;
    chunks.push(
      `- in_${p} + NET net_${p % targetNetCount} + DIRECTION INPUT + USE SIGNAL + LAYER M1 ( -100 -100 ) ( 100 100 ) + FIXED ( 100 ${py} ) N ;`,
    );
  }
  for (let p = 0; p < pinCount - halfPins; p++) {
    const py = margin + Math.min(rows - 1, p * Math.max(1, Math.floor(rows / Math.max(1, pinCount - halfPins)))) * rowPitchY + 1200;
    chunks.push(
      `- out_${p} + NET net_${p % targetNetCount} + DIRECTION OUTPUT + USE SIGNAL + LAYER M1 ( -100 -100 ) ( 100 100 ) + FIXED ( ${dieMaxX - 100} ${py} ) N ;`,
    );
  }
  chunks.push('END PINS', '');

  // SPECIALNETS: VDD and VSS followpins + M3/M4 stripes
  const railEndX = margin + coreWidth;
  chunks.push('SPECIALNETS 2 ;');

  const vddSegs: string[] = [];
  const vssSegs: string[] = [];
  for (let r = 0; r <= rows; r++) {
    const y = margin + r * rowPitchY;
    const target = r % 2 === 0 ? vssSegs : vddSegs;
    const prefix = target.length === 0 ? '  + ROUTED' : '  + NEW';
    target.push(`${prefix} M1 200 + SHAPE FOLLOWPIN ( ${margin} ${y} ) ( ${railEndX} * )`);
  }

  // Vertical M4 stripes every 16 columns
  const stripeStepX = Math.max(cellPitchX, 16 * cellPitchX);
  for (let sx = margin + 4000, idx = 0; sx < railEndX; sx += stripeStepX, idx++) {
    const target = idx % 2 === 0 ? vddSegs : vssSegs;
    const prefix = target.length === 0 ? '  + ROUTED' : '  + NEW';
    target.push(`${prefix} M4 800 + SHAPE STRIPE ( ${sx} ${margin} ) ( * ${margin + coreHeight} )`);
  }

  // Horizontal M3 stripes every 16 rows
  const stripeStepY = Math.max(rowPitchY, 16 * rowPitchY);
  for (let sy = margin + 1250, idx = 0; sy < margin + coreHeight; sy += stripeStepY, idx++) {
    const target = idx % 2 === 0 ? vddSegs : vssSegs;
    const prefix = target.length === 0 ? '  + ROUTED' : '  + NEW';
    target.push(`${prefix} M3 600 + SHAPE STRIPE ( ${margin} ${sy} ) ( ${railEndX} * )`);
  }

  chunks.push('- VDD ( * VDD ) + USE POWER', ...vddSegs, '  ;');
  chunks.push('- VSS ( * VSS ) + USE GROUND', ...vssSegs, '  ;');
  chunks.push('END SPECIALNETS', '');

  // ~2,500 routed signal nets (scaled cleanly when cellCount < 25000)
  const stride = Math.max(1, Math.floor((count - 1) / targetNetCount));
  const netLines: string[] = [];

  for (let n = 0; n < targetNetCount; n++) {
    const srcIdx = (n * stride) % Math.max(1, count - 1);
    const dstIdx = Math.min(count - 1, srcIdx + 1);
    const srcR = Math.floor(srcIdx / cols);
    const srcC = srcIdx - srcR * cols;
    const dstR = Math.floor(dstIdx / cols);
    const dstC = dstIdx - dstR * cols;

    const sx = margin + srcC * cellPitchX + 750;
    const sy = margin + srcR * rowPitchY + 1200;
    const dx = margin + dstC * cellPitchX + 250;
    const dy = margin + dstR * rowPitchY + 1200;
    const midX = sx + Math.floor((dx - sx) / 2);

    const srcPin = outPins[srcIdx & 3];
    const dstPin = inPins[dstIdx & 3];

    if (sy === dy) {
      netLines.push(
        `- net_${n} ( u_${srcIdx} ${srcPin} ) ( u_${dstIdx} ${dstPin} ) + ROUTED M1 140 ( ${sx} ${sy} ) ( ${dx} * ) ;`,
      );
    } else {
      netLines.push(
        `- net_${n} ( u_${srcIdx} ${srcPin} ) ( u_${dstIdx} ${dstPin} ) + ROUTED M1 140 ( ${sx} ${sy} ) ( ${midX} * ) VIA12 NEW M2 160 ( ${midX} ${sy} ) ( * ${dy} ) VIA12 NEW M1 140 ( ${midX} ${dy} ) ( ${dx} * ) ;`,
      );
    }
  }

  chunks.push(`NETS ${netLines.length} ;`, ...netLines, 'END NETS', '', 'END DESIGN');

  return [
    { name: 'bench_cells.lef', content: BENCH_CELLS_LEF },
    { name: 'bench_25k.def', content: chunks.join('\n') + '\n' },
  ];
}
