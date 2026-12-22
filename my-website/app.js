import { initializeAuth } from "./js/auth.js";
import { initializeBooking } from "./js/booking.js";
import { initializeClassroomDemo } from "./js/classroom-demo.js";
import { initializeLumina } from "./js/lumina.js";
import { initializeNavigation } from "./js/navigation.js";
import { initializeSiteContent } from "./js/site-content.js";
import { initializeWidgets } from "./js/widgets.js";

initializeNavigation();
initializeSiteContent();
initializeBooking();
initializeClassroomDemo();
initializeLumina();
initializeAuth();
initializeWidgets();
