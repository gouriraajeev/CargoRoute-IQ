package com.example.demo.serviceimpl;

import com.example.demo.dto.BookingDTO;
import com.example.demo.dto.ShipperDTO;
import com.example.demo.entity.Booking;
import com.example.demo.entity.Shipper;
import com.example.demo.entity.enums.BookingStatus;
import com.example.demo.exception.BadRequestException;
import com.example.demo.exception.ResourceNotFoundException;
import com.example.demo.repository.BookingRepository;
import com.example.demo.repository.ShipperRepository;
import com.example.demo.security.JwtUtil;
import com.example.demo.service.BookingService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class BookingServiceImpl implements BookingService {

    @Autowired
    private BookingRepository repo;

    @Autowired
    private ShipperRepository shipperRepo;

    @Autowired
    private JwtUtil jwtUtil;

    // ───────────── Create Booking ─────────────

    @Override
    public BookingDTO createBooking(BookingDTO b) {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String token = (authentication != null && authentication.getCredentials() instanceof String t) ? t : null;
        Long createdByUserId = (token != null) ? jwtUtil.extractUserId(token) : null;

        if (b == null) {
            throw new BadRequestException("Booking request body must not be null");
        }

        if (createdByUserId == null) {
            throw new BadRequestException("User authentication is required to create a booking");
        }

        if (b.getShipper() == null || b.getShipper().getShipperID() == null) {
            throw new BadRequestException("A valid shipper ID is required");
        }
        if (b.getOriginSiteID() == null || b.getDestinationSiteID() == null) {
            throw new BadRequestException("Origin and destination site IDs are required");
        }
        if (b.getOriginSiteID().equals(b.getDestinationSiteID())) {
            throw new BadRequestException("Origin and destination site IDs must be different");
        }
        if (b.getCommodity() == null || b.getCommodity().isBlank()) {
            throw new BadRequestException("Commodity description is required");
        }
        if (b.getPickupWindowStart() == null || b.getPickupWindowEnd() == null) {
            throw new BadRequestException("Pickup window start and end times are required");
        }
        if (!b.getPickupWindowEnd().isAfter(b.getPickupWindowStart())) {
            throw new BadRequestException("Pickup window end must be after pickup window start");
        }
        if (b.getWeightKg() == null || b.getWeightKg() <= 0) {
            throw new BadRequestException("Weight must be positive");
        }
        if (b.getVolumeM3() == null || b.getVolumeM3() <= 0) {
            throw new BadRequestException("Volume must be positive");
        }
        if (b.getPieces() == null || b.getPieces() <= 0) {
            throw new BadRequestException("Pieces must be positive");
        }

        if (b.getStatus() == null) {
            b.setStatus(BookingStatus.SUBMITTED);
        }

        b.setCreatedByUserId(createdByUserId);

        Booking saved = repo.save(convertToEntity(b));
        return convertToDTO(saved);
    }

    // ───────────── Fetch All Bookings ─────────────

    @Override
    public List<BookingDTO> getAllBookings() {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String role = jwtUtil.extractRole(authentication);

        if (List.of(
                "ADMIN", "DISPATCHER", "FLEETMANAGER",
                "WAREHOUSEMANAGER", "WAREHOUSE_MANAGER",
                "BILLINGCLERK", "BILLING_CLERK",
                "ANALYST", "DRIVER"
        ).contains(role.toUpperCase())) {
            return repo.findAll().stream().map(this::convertToDTO).collect(Collectors.toList());
        }

        String token = (authentication.getCredentials() instanceof String t) ? t : null;
        Long userId = (token != null) ? jwtUtil.extractUserId(token) : null;


        return repo.findByCreatedByUserId(userId)
                .stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    // ───────────── Get Booking by ID ─────────────

    @Override
    public BookingDTO getBookingById(Long id) {
        Booking booking = repo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking with ID " + id + " not found"));
        return convertToDTO(booking);
    }

    // ───────────── Update Booking Status ─────────────

    @Override
    public BookingDTO updateBookingStatus(Long id, BookingStatus status) {

        Booking booking = repo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking with ID " + id + " not found"));

        booking.setStatus(status);
        return convertToDTO(repo.save(booking));
    }

    // ───────────── Filters ─────────────

    @Override
    public List<BookingDTO> getByBookingStatus(BookingStatus status) {
        return repo.findByStatus(status)
                .stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    @Override
    public List<BookingDTO> getByShipperId(Long shipperID) {
        return repo.findByShipper_ShipperID(shipperID)
                .stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    // ───────────── Mapping Helpers ─────────────

    private Booking convertToEntity(BookingDTO dto) {
        Booking booking = new Booking();
        booking.setBookingID(dto.getBookingID());
        booking.setShipper(convertShipperToEntity(dto.getShipper()));
        booking.setOriginSiteID(dto.getOriginSiteID());
        booking.setDestinationSiteID(dto.getDestinationSiteID());
        booking.setPickupWindowStart(dto.getPickupWindowStart());
        booking.setPickupWindowEnd(dto.getPickupWindowEnd());
        booking.setDeliveryWindowStart(dto.getDeliveryWindowStart());
        booking.setDeliveryWindowEnd(dto.getDeliveryWindowEnd());
        booking.setWeightKg(dto.getWeightKg());
        booking.setVolumeM3(dto.getVolumeM3());
        booking.setPieces(dto.getPieces());
        booking.setCommodity(dto.getCommodity());
        booking.setSpecialHandlingFlags(dto.getSpecialHandlingFlags());
        booking.setStatus(dto.getStatus());
        booking.setCreatedByUserId(dto.getCreatedByUserId());
        return booking;
    }

    private BookingDTO convertToDTO(Booking booking) {
        BookingDTO dto = new BookingDTO();
        dto.setBookingID(booking.getBookingID());
        dto.setShipper(convertShipperToDTO(booking.getShipper()));
        dto.setOriginSiteID(booking.getOriginSiteID());
        dto.setDestinationSiteID(booking.getDestinationSiteID());
        dto.setPickupWindowStart(booking.getPickupWindowStart());
        dto.setPickupWindowEnd(booking.getPickupWindowEnd());
        dto.setDeliveryWindowStart(booking.getDeliveryWindowStart());
        dto.setDeliveryWindowEnd(booking.getDeliveryWindowEnd());
        dto.setWeightKg(booking.getWeightKg());
        dto.setVolumeM3(booking.getVolumeM3());
        dto.setPieces(booking.getPieces());
        dto.setCommodity(booking.getCommodity());
        dto.setSpecialHandlingFlags(booking.getSpecialHandlingFlags());
        dto.setStatus(booking.getStatus());
        dto.setCreatedByUserId(booking.getCreatedByUserId());
        dto.setCreatedAt(booking.getCreatedAt());
        return dto;
    }

    private Shipper convertShipperToEntity(ShipperDTO dto) {
        if (dto == null || dto.getShipperID() == null) {
            throw new BadRequestException("Shipper ID is required");
        }
        return shipperRepo.findById(dto.getShipperID())
                .orElseThrow(() ->
                        new ResourceNotFoundException("Shipper with ID " + dto.getShipperID() + " not found"));
    }

    private ShipperDTO convertShipperToDTO(Shipper shipper) {
        if (shipper == null) return null;
        ShipperDTO dto = new ShipperDTO();
        dto.setShipperID(shipper.getShipperID());
        dto.setName(shipper.getName());
        dto.setContactInfo(shipper.getContactInfo());
        dto.setAccountTerms(shipper.getAccountTerms());
        dto.setStatus(shipper.getStatus());
        return dto;
    }
}